// Habillage commun des pages rendues par le serveur (articles, joueurs, clubs, classement) : en-tête, pied de page,
// balises de référencement et outils d'échappement.
// Le site lui-même s'affiche en JavaScript : ces pages donnent aux moteurs de recherche, aux aperçus de partage et aux
// assistants d'IA le texte complet, sans script.
'use strict';
const SITE = 'https://www.hoopsalla.xyz', NAME = 'HoopSalla';
const LANGS = ['fr', 'ar', 'en'], OG = {fr: 'fr_FR', ar: 'ar_TN', en: 'en_US'}, LOCALE = {fr: 'fr-FR', ar: 'ar-TN-u-nu-latn', en: 'en-GB'};
const FONTS = 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Barlow+Condensed:wght@600;700;800&family=Cairo:wght@400;600;700;800&family=Outfit:wght@800&display=swap';
const T = {
  slogan: {fr: 'Le basket arabe en chiffres', ar: 'كرة السلة العربية بالأرقام', en: 'Arab basketball by the numbers'},
  players: {fr: 'Joueurs', ar: 'اللاعبون', en: 'Players'},
  table: {fr: 'Classement', ar: 'الترتيب', en: 'Standings'},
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
const prefix = l => l === 'fr' ? '' : '/' + l;
const listPath = (l = 'fr') => prefix(l) + '/articles';

// Données structurées : bloc JSON inerte (jamais exécuté), « < » neutralisé pour ne pas fermer la balise.
const jsonLd = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const publisher = {'@type': 'Organization', name: NAME, url: SITE + '/', sameAs: ['https://www.instagram.com/hoopsalla/', 'https://www.facebook.com/hoopsalla/'], logo: {'@type': 'ImageObject', url: SITE + '/apple-touch-icon.png'}};

function shell({l, title, description, path = '', paths = {}, type = 'website', image, sized = !image, imageAlt = '', head = '', body, noindex = false}) {
  const alternates = Object.entries(paths);
  return '<!doctype html>\n<html lang="' + l + '" dir="' + dir(l) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0a1530">' +
    '<title>' + esc(title) + ' · ' + NAME + '</title>' + (description ? '<meta name="description" content="' + esc(description) + '">' : '') +
    (noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="max-image-preview:large,max-snippet:-1"><link rel="canonical" href="' + SITE + esc(path) + '">' +
      alternates.map(([k, p]) => '<link rel="alternate" hreflang="' + k + '" href="' + SITE + esc(p) + '">').join('') + '<link rel="alternate" hreflang="x-default" href="' + SITE + esc(paths.fr ?? path) + '">' +
      '<meta property="og:type" content="' + type + '"><meta property="og:url" content="' + SITE + esc(path) + '"><meta property="og:site_name" content="' + NAME + '"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(description) + '">' +
      '<meta property="og:image" content="' + esc(image || SITE + '/og-image.png') + '">' + (sized ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : '') + (imageAlt ? '<meta property="og:image:alt" content="' + esc(imageAlt) + '">' : '') +
      '<meta property="og:locale" content="' + OG[l] + '">' + alternates.filter(([k]) => k !== l).map(([k]) => '<meta property="og:locale:alternate" content="' + OG[k] + '">').join('') + '<meta name="twitter:card" content="summary_large_image">') + head +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="' + esc(FONTS) + '"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/styles.css"></head>\n' +
    '<body class="article-page"><header class="annex-header"><a class="brand" href="/"><span class="logo" aria-hidden="true"></span><div><span class="brand-name">hoopsalla</span> <small>' + esc(T.slogan[l]) + '</small></div></a>' +
    (alternates.length > 1 ? '<nav class="lang-switch" aria-label="' + esc(T.langs[l]) + '">' + alternates.map(([k, p]) => '<a href="' + esc(p) + '" hreflang="' + k + '" lang="' + k + '" data-page-lang="' + k + '"' + (k === l ? ' class="active" aria-current="page"' : '') + '>' + (k === 'ar' ? 'ع' : k.toUpperCase()) + '</a>').join('') + '</nav>' : '') + '</header>\n' +
    '<main>' + body + '</main>\n<footer><p class="foot-brand"><span class="logo" aria-hidden="true"></span><span><b class="brand-name">hoopsalla</b><span>' + esc(T.slogan[l]) + '</span></span></p>' + SOCIAL + '<p class="foot-text"><a href="/">' + esc(T.open[l]) + '</a> · <a href="' + prefix(l) + '/classement">' + esc(T.table[l]) + '</a> · <a href="' + prefix(l) + '/joueurs">' + esc(T.players[l]) + '</a> · <a href="' + listPath(l) + '">' + esc(T.list[l]) + '</a> · <a href="/confidentialite.html">' + esc(T.privacy[l]) + '</a></p></footer>' +
    '<script type="module" src="/article.js"></script></body></html>';
}

module.exports = {SITE, NAME, LANGS, LOCALE, T, esc, https, web, host, dir, day, listPath, jsonLd, publisher, prefix, shell};
