// Rubrique Actualités : analyses de matchs, avant-matchs, actualités et interviews en articles.
// Articles rédigés et relus, servis par /api/news (le public ne reçoit que les articles publiés).
// Chaque article affiche son auteur, sa date, son origine (rédaction ou synthèse des feuilles relue),
// ses sources et sa note de correction. Textes en français, arabe et anglais ; le français sert de repli
// et le lecteur en est averti. Le contenu des articles n'est jamais retraduit par i18n.js (data-no-tr).
// Point d'accroche pour d'autres flux (synthèses automatiques) : window.NewsFeed.register(fn), fn(ctx)
// renvoie des éléments {id, kind, date, title, summary, html, match_id, team_codes} affichés comme cartes.
import {lang, L, locale} from './i18n.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const safeUrl = (u, https = false) => { try { const x = new URL(u); return x.protocol === 'https:' || (!https && x.protocol === 'http:') ? x.href : ''; } catch { return ''; } };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export const KINDS = {
  analyse: {fr: 'Analyse', ar: 'تحليل', en: 'Analysis'},
  bilan: {fr: 'Bilan de journée', ar: 'حصيلة الجولة', en: 'Matchday review'},
  'avant-match': {fr: 'Avant-match', ar: 'ما قبل المباراة', en: 'Preview'},
  actualite: {fr: 'Actualité', ar: 'خبر', en: 'News'},
  interview: {fr: 'Interview', ar: 'حوار', en: 'Interview'},
  portrait: {fr: 'Portrait', ar: 'بورتريه', en: 'Profile'},
};
const ORIGIN = {
  redaction: {fr: 'Article de la rédaction', ar: 'مقال من هيئة التحرير', en: 'Editorial article'},
  synthese: {fr: 'Synthèse des feuilles de match, relue par la rédaction', ar: 'ملخّص من أوراق المباريات، راجعته هيئة التحرير', en: 'Box-score synthesis, reviewed by the editors'},
  auto: {fr: 'Synthèse automatique des statistiques', ar: 'ملخّص آلي للإحصائيات', en: 'Automatic stats synthesis'},
  feuille: {fr: 'Analyse chiffrée établie à partir de la feuille de match officielle', ar: 'تحليل بالأرقام انطلاقًا من ورقة المباراة الرسمية', en: 'Numbers-based analysis built from the official box score'},
};
const W = {
  title: {fr: 'Actualités', ar: 'الأخبار', en: 'News'},
  intro: {fr: 'Analyses de matchs, avant-matchs et actualités du championnat. Chaque article indique son auteur, ses sources et s’il s’appuie sur les feuilles de match.', ar: 'تحليلات المباريات وما قبلها وأخبار البطولة. يذكر كل مقال كاتبه ومصادره وما إذا كان يعتمد على أوراق المباريات.', en: 'Game analyses, previews and league news. Every article shows its author, its sources and whether it is based on the box scores.'},
  all: {fr: 'Tout', ar: 'الكل', en: 'All'},
  loading: {fr: 'Chargement des articles…', ar: 'جارٍ تحميل المقالات…', en: 'Loading articles…'},
  error: {fr: 'Articles indisponibles pour le moment.', ar: 'المقالات غير متاحة حاليًا.', en: 'Articles are unavailable right now.'},
  retry: {fr: 'Réessayer', ar: 'أعد المحاولة', en: 'Retry'},
  empty: {fr: 'Aucun article publié pour l’instant. Les analyses des matchs arrivent après relecture.', ar: 'لا توجد مقالات منشورة حاليًا. ستصل تحليلات المباريات بعد المراجعة.', en: 'No published article yet. Game analyses will appear once reviewed.'},
  emptyKind: {fr: 'Aucun article dans cette rubrique.', ar: 'لا توجد مقالات في هذا القسم.', en: 'No article in this section.'},
  read: {fr: 'Lire l’article', ar: 'اقرأ المقال', en: 'Read the article'},
  back: {fr: 'Toutes les actualités', ar: 'كل الأخبار', en: 'All news'},
  by: {fr: 'Par', ar: 'بقلم', en: 'By'},
  updated: {fr: 'Mis à jour le', ar: 'حُدّث في', en: 'Updated'},
  correction: {fr: 'Correction', ar: 'تصحيح', en: 'Correction'},
  sources: {fr: 'Sources', ar: 'المصادر', en: 'Sources'},
  sheet: {fr: 'Fiche du match', ar: 'ورقة المباراة', en: 'Game sheet'},
  related: {fr: 'À lire aussi', ar: 'اقرأ أيضًا', en: 'Read also'},
  fallback: {fr: '', ar: 'هذا المقال غير متوفر بالعربية بعد: النص الأصلي بالفرنسية.', en: 'This article is not available in English yet: original French text.'},
  notFound: {fr: 'Article introuvable ou retiré.', ar: 'المقال غير موجود أو تم سحبه.', en: 'Article not found or withdrawn.'},
  draft: {fr: 'Brouillon : visible uniquement par l’administration', ar: 'مسودة: مرئية للإدارة فقط', en: 'Draft: visible to administrators only'},
  copy: {fr: 'Copier le lien', ar: 'نسخ الرابط', en: 'Copy link'},
  copied: {fr: 'Lien copié', ar: 'تم نسخ الرابط', en: 'Link copied'},
  hidden: {fr: 'Scores masqués : cet article révèle le résultat.', ar: 'النتائج مخفية: هذا المقال يكشف النتيجة.', en: 'Scores hidden: this article reveals the result.'},
  reveal: {fr: 'Afficher quand même', ar: 'اعرض على أي حال', en: 'Show anyway'},
  hiddenTitle: {fr: 'Analyse du match', ar: 'تحليل المباراة', en: 'Game analysis'},
  aboutGame: {fr: 'Analyses de ce match', ar: 'تحليلات هذه المباراة', en: 'Analyses of this game'},
  aboutClub: {fr: 'Actualités du club', ar: 'أخبار النادي', en: 'Club news'},
  latest: {fr: 'À la une', ar: 'في الواجهة', en: 'Top stories'},
  allNews: {fr: 'Toutes les actualités →', ar: 'كل الأخبار ←', en: 'All news →'},
  minutes: {fr: '# min de lecture', ar: '# د للقراءة', en: '# min read'},
  filter: {fr: 'Rubrique', ar: 'القسم', en: 'Section'},
  club: {fr: 'Club', ar: 'النادي', en: 'Club'},
  allClubs: {fr: 'Tous les clubs', ar: 'كل الأندية', en: 'All clubs'},
  more: {fr: 'Voir plus d’articles', ar: 'عرض مقالات أخرى', en: 'Show more articles'},
  official: {fr: 'Officiel FTBB', ar: 'رسمي FTBB', en: 'FTBB official'},
  officialTitle: {fr: 'Annonces officielles de la FTBB', ar: 'إعلانات الجامعة التونسية لكرة السلة', en: 'FTBB official announcements'},
  officialNote: {fr: 'Titres et liens publiés par la Fédération tunisienne de basketball sur ftbb.org.tn. Les textes se lisent sur son site, dans leur langue d’origine.', ar: 'عناوين وروابط نشرتها الجامعة التونسية لكرة السلة على موقع ftbb.org.tn. تُقرأ النصوص على موقعها بلغتها الأصلية.', en: 'Headlines and links published by the Tunisian Basketball Federation on ftbb.org.tn. Read the full texts on its site, in their original language.'},
  officialRead: {fr: 'Lire sur ftbb.org.tn', ar: 'اقرأ على ftbb.org.tn', en: 'Read on ftbb.org.tn'},
  officialAll: {fr: 'Toutes les annonces →', ar: 'كل الإعلانات ←', en: 'All announcements →'},
  officialError: {fr: 'Annonces de la FTBB indisponibles pour le moment.', ar: 'إعلانات الجامعة غير متاحة حاليًا.', en: 'FTBB announcements are unavailable right now.'},
};
const CATS = {actualites: {fr: 'Actualité', ar: 'خبر', en: 'News'}, communiques: {fr: 'Communiqué', ar: 'بلاغ', en: 'Press release'}};
const w = k => L(W[k]);

let limit = 13;
let cache = null, offCache = null, ctx = {rerender: () => {}, getAuth: () => ''};
const revealed = new Set();
const feeds = [];
export function initNews(c) { ctx = {...ctx, ...c}; }
export function resetNews() { cache = null; offCache = null; }
// Annonces officielles de la FTBB (titre, date, catégorie, lien), servies par /api/news?official=1.
export function loadOfficial() {
  if (offCache) return offCache;
  const c = offCache = {status: 'loading', items: []};
  const a = ctx.getAuth();
  fetch('/api/news?official=1', {headers: a ? {Authorization: a} : {}})
    .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j || !Array.isArray(j.items)) throw Error(j?.error || 'HTTP ' + r.status); c.status = 'ok'; c.items = j.items.filter(x => safeUrl(x.url, true) && host(x.url) === 'ftbb.org.tn'); })
    .catch(e => { c.status = 'error'; c.error = e.message; })
    .finally(() => { if (offCache === c) ctx.rerender(); });
  return c;
}
function officialCard(x) {
  const l = x.lang === 'ar' ? 'ar' : 'fr';
  return '<article class="nw-card nw-off"><div class="nw-meta"><span class="nw-kind k-officiel">' + esc(w('official')) + '</span><span class="nw-cat">' + esc(L(CATS[x.category] ?? CATS.actualites)) + '</span></div>' +
    '<h3 data-no-tr lang="' + l + '" dir="' + (l === 'ar' ? 'rtl' : 'ltr') + '"><a href="' + esc(safeUrl(x.url, true)) + '" target="_blank" rel="noopener">' + esc(x.title) + '</a></h3>' +
    '<p class="nw-by"><span>' + esc(day(x.date)) + '</span><a class="nw-ext" href="' + esc(safeUrl(x.url, true)) + '" target="_blank" rel="noopener">' + esc(w('officialRead')) + ' <span aria-hidden="true">↗</span></a></p></article>';
}
// Bloc des dernières annonces officielles (accueil, liste) ; '' tant qu'il n'y en a pas.
export function officialPanel(o, max = 3, more = true) {
  const c = loadOfficial();
  if (c.status !== 'ok' || !c.items.length) return '';
  return '<section class="panel news-mini nw-official"><div class="panel-head"><h2>' + esc(w('officialTitle')) + '</h2>' + (more ? '<a href="#tab=news&nkind=officiel" data-goto-official="1">' + esc(w('officialAll')) + '</a>' : '') + '</div><div class="nw-grid">' + c.items.slice(0, max).map(officialCard).join('') + '</div></section>';
}
export function loadNews() {
  if (cache) return cache;
  const c = cache = {status: 'loading', articles: []};
  const a = ctx.getAuth();
  fetch('/api/news', {headers: a ? {Authorization: a} : {}, cache: a ? 'no-store' : 'default'})
    .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j || !Array.isArray(j.articles)) throw Error(j?.error || 'HTTP ' + r.status); c.status = 'ok'; c.articles = j.articles; })
    .catch(e => { c.status = 'error'; c.error = e.message; })
    .finally(() => { if (cache === c) ctx.rerender(); });
  return c;
}
// Autres flux d'articles (p. ex. synthèses automatiques) : fonction appelée à chaque rendu.
if (typeof window !== 'undefined') window.NewsFeed = {register(fn) { if (typeof fn === 'function' && !feeds.includes(fn)) { feeds.push(fn); ctx.rerender(); } }};

// Champ dans la langue du lecteur, le français sinon ; [texte, langue réellement affichée].
export function localized(a, field) {
  const v = a[field + '_' + lang];
  if (lang !== 'fr' && v && String(v).trim()) return [v, lang];
  return [a[field + '_fr'] ?? '', 'fr'];
}

// Texte des articles : sous-ensemble de Markdown (## titre, ### sous-titre, - liste, 1. liste, > citation,
// **gras**, *italique*, [lien](https://…)). Tout est échappé avant mise en forme : aucun HTML saisi n'est rendu.
function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => { const u = safeUrl(href.replace(/&amp;/g, '&')); return u ? '<a href="' + esc(u) + '" rel="noopener nofollow" target="_blank">' + label + '</a>' : label; });
}
export function renderBody(src) {
  const out = [];
  for (const block of String(src ?? '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = block.split('\n').map(x => x.trimEnd()).filter(x => x.trim());
    if (!lines.length) continue;
    const first = lines[0].trim();
    if (/^###\s+/.test(first) && lines.length === 1) out.push('<h4>' + inline(first.replace(/^###\s+/, '')) + '</h4>');
    else if (/^##\s+/.test(first) && lines.length === 1) out.push('<h3>' + inline(first.replace(/^##\s+/, '')) + '</h3>');
    else if (lines.every(x => /^\s*[-*]\s+/.test(x))) out.push('<ul>' + lines.map(x => '<li>' + inline(x.replace(/^\s*[-*]\s+/, '')) + '</li>').join('') + '</ul>');
    else if (lines.every(x => /^\s*\d+[.)]\s+/.test(x))) out.push('<ol>' + lines.map(x => '<li>' + inline(x.replace(/^\s*\d+[.)]\s+/, '')) + '</li>').join('') + '</ol>');
    else if (lines.every(x => /^\s*>/.test(x))) out.push('<blockquote>' + lines.map(x => inline(x.replace(/^\s*>\s?/, ''))).join('<br>') + '</blockquote>');
    else out.push('<p>' + lines.map(x => inline(x.trim())).join('<br>') + '</p>');
  }
  return out.join('');
}
const words = s => String(s ?? '').split(/\s+/).filter(Boolean).length;
const readTime = a => Math.max(1, Math.round(words(localized(a, 'body')[0]) / 200));
const day = iso => iso ? new Date(iso).toLocaleDateString(locale(), {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis'}) : '';
const kindLabel = k => k === 'officiel' ? w('official') : L(KINDS[k] ?? KINDS.actualite);

// Articles de tous les flux, du plus récent au plus ancien.
function allArticles(o) {
  const c = loadNews();
  const extra = [];
  for (const fn of feeds) { try { for (const x of fn(o) ?? []) {
    // Article complet généré (champs title_fr…body_en) : lu comme un article ; sinon carte HTML d'un autre module.
    if (x?.slug && x.title_fr) extra.push({...x, status: 'published', generated: true});
    else if (x?.id && x.title) extra.push({...x, slug: 'auto-' + x.id, origin: 'auto', status: 'published', published_at: x.date, auto: true});
  } } catch {} }
  // Un article rédigé lié au même match remplace l'analyse générée.
  const written = new Set(c.articles.filter(a => a.match_id).map(a => a.match_id));
  const gen = extra.filter(x => !(x.generated && written.has(x.match_id)));
  return {c, list: [...c.articles, ...gen].sort((a, b) => String(b.published_at ?? b.updated_at ?? '').localeCompare(String(a.published_at ?? a.updated_at ?? '')))};
}
// Un article d'analyse lié à un match terminé révèle le résultat : masqué si le visiteur masque les scores.
const spoils = (a, o) => o.hideScores && !revealed.has(a.slug) && ((a.match_id && (a.kind === 'analyse' || a.kind === 'interview')) || a.kind === 'bilan');

// Clubs concernés ; sur les cartes, 4 au plus puis « +N » (liste complète dans l'article).
function teamsLine(a, o, max = 99) {
  const codes = a.team_codes?.length ? a.team_codes : (() => { const g = o.matches?.find(x => x.id === a.match_id); return g ? [g.home_team, g.away_team] : []; })();
  const shown = codes.length > max ? codes.slice(0, max - 1) : codes, rest = codes.length - shown.length;
  return codes.length ? '<span class="nw-teams">' + shown.map(c => o.crest(c, 'xs') + '<abbr class="team-code" title="' + esc(o.teamName(c)) + '">' + esc(c) + '</abbr>').join('') + (rest ? '<span class="nw-more-teams" title="' + esc(codes.slice(shown.length).join(', ')) + '">+' + rest + '</span>' : '') + '</span>' : '';
}
function card(a, o, big = false) {
  const hide = spoils(a, o);
  const [title, tl] = a.auto ? [a.title, 'fr'] : localized(a, 'title');
  const [summary, sl] = a.auto ? [a.summary ?? '', 'fr'] : localized(a, 'summary');
  const g = o.matches?.find(x => x.id === a.match_id);
  const shown = hide ? (a.kind === 'bilan' ? kindLabel('bilan') + ' · J' + a.round_no : L(W.hiddenTitle) + (g ? ' · ' + g.home_team + ' – ' + g.away_team : '')) : title;
  const cover = !hide && big && safeUrl(a.cover_url, true);
  const spark = !hide && a.match_id && o.spark ? o.spark(a.match_id) : '';
  return '<article class="nw-card' + (big ? ' big' : '') + (a.status === 'draft' ? ' draft' : '') + '">' +
    (cover ? '<img class="nw-cover" src="' + esc(cover) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
    '<div class="nw-meta"><span class="nw-kind k-' + esc(a.kind) + '">' + esc(kindLabel(a.kind)) + '</span>' + teamsLine(a, o, 4) + spark + (a.status === 'draft' ? '<span class="nw-draft">' + esc(L({fr: 'Brouillon', ar: 'مسودة', en: 'Draft'})) + '</span>' : '') + '</div>' +
    '<h3 data-no-tr' + (hide ? '' : ' lang="' + tl + '" dir="' + (tl === 'ar' ? 'rtl' : 'auto') + '"') + '><button type="button" class="nw-open" data-article="' + esc(a.slug) + '">' + esc(shown) + '</button></h3>' +
    (!hide && summary && sl === tl ? '<p class="nw-sum" data-no-tr lang="' + sl + '" dir="' + (sl === 'ar' ? 'rtl' : 'auto') + '">' + esc(summary) + '</p>' : '') +
    '<p class="nw-by"><span>' + esc(day(a.published_at ?? a.updated_at)) + '</span>' + (a.author ? '<span>' + esc(w('by')) + ' <span data-no-tr>' + esc(a.author) + '</span></span>' : '') + (a.auto ? '' : '<span>' + esc(w('minutes').replace('#', readTime(a))) + '</span>') + '</p></article>';
}
function stateBlock(c) {
  if (c.status === 'loading') return '<p class="muted" role="status">' + esc(w('loading')) + '</p>';
  if (c.status === 'error') return '<div class="notice">' + esc(w('error')) + ' <button type="button" class="link-btn" data-news-retry="1">' + esc(w('retry')) + '</button></div>';
  return '';
}

// Écran de l'onglet : liste filtrable ou lecture d'un article (o.state.article).
export function newsScreen(o) {
  const {c, list} = allArticles(o);
  if (o.state.article) return articleView(o, c, list);
  const off = loadOfficial();
  const kinds = Object.keys(KINDS).filter(k => list.some(a => a.kind === k));
  if (off.status === 'ok' && off.items.length) kinds.push('officiel');
  const kind = kinds.includes(o.state.nkind) ? o.state.nkind : 'all';
  // Filtre club : clubs cochés ou équipes du match lié.
  const teamsOf = a => a.team_codes?.length ? a.team_codes : (g => g ? [g.home_team, g.away_team] : [])(o.matches?.find(x => x.id === a.match_id));
  const clubs = [...new Set(list.flatMap(teamsOf))].sort();
  const team = clubs.includes(o.state.nteam) ? o.state.nteam : '';
  const all = list.filter(a => (kind === 'all' || a.kind === kind) && (!team || teamsOf(a).includes(team)));
  const shown = all.slice(0, limit);
  const chips = kinds.length > 1 || kind === 'officiel' ? '<div class="nw-chips" role="group" aria-label="' + esc(w('filter')) + '">' + [['all', w('all')], ...kinds.map(k => [k, kindLabel(k)])].map(([k, l]) => '<button type="button" class="chip-btn' + (k === kind ? ' on' : '') + '" data-nkind="' + esc(k) + '" aria-pressed="' + (k === kind) + '">' + esc(l) + '</button>').join('') + '</div>' : '';
  const [lead, ...rest] = shown;
  const body = stateBlock(c) || (!list.length ? '<p class="muted">' + esc(w('empty')) + '</p>' : !shown.length ? '<p class="muted">' + esc(w('emptyKind')) + '</p>' :
    card(lead, o, true) + (rest.length ? '<div class="nw-grid">' + rest.map(a => card(a, o)).join('') + '</div>' : ''));
  const clubSel = clubs.length > 2 ? '<label class="nw-club"><span>' + esc(w('club')) + '</span><select data-nteam="1"><option value="">' + esc(w('allClubs')) + '</option>' + clubs.map(c => '<option value="' + esc(c) + '"' + (c === team ? ' selected' : '') + '>' + esc(c + ' · ' + o.teamName(c)) + '</option>').join('') + '</select></label>' : '';
  if (kind === 'officiel') {
    const xs = off.items.slice(0, limit + 12);
    return '<section class="panel news"><p class="nw-intro">' + esc(w('officialNote')) + '</p><div class="nw-tools">' + chips + '</div><div class="nw-grid nw-off-list">' + xs.map(officialCard).join('') + '</div></section>';
  }
  const more = all.length > shown.length ? '<div class="nw-more"><button type="button" class="secondary" data-news-more="1">' + esc(w('more')) + '</button><small>' + shown.length + ' / ' + all.length + '</small></div>' : '';
  const offErr = off.status === 'error' && kind === 'all' && !team ? '<p class="muted nw-off-err">' + esc(w('officialError')) + '</p>' : '';
  return '<section class="panel news"><p class="nw-intro">' + esc(w('intro')) + '</p><div class="nw-tools">' + chips + clubSel + '</div>' + body + more + '</section>' + (kind === 'all' && !team ? officialPanel(o, 3) : '') + offErr;
}

function articleView(o, c, list) {
  const back = '<button type="button" class="secondary back-board" data-news-back="1">' + (lang === 'ar' ? '→' : '←') + ' ' + esc(w('back')) + '</button>';
  const a = list.find(x => x.slug === o.state.article);
  if (!a) return back + '<section class="panel">' + (stateBlock(c) || '<p class="muted">' + esc(w('notFound')) + '</p>') + '</section>';
  if (spoils(a, o)) return back + '<section class="panel nw-article"><p class="nw-kind k-' + esc(a.kind) + '">' + esc(kindLabel(a.kind)) + '</p><div class="notice">' + esc(w('hidden')) + ' <button type="button" class="link-btn" data-reveal-article="' + esc(a.slug) + '">' + esc(w('reveal')) + '</button></div></section>';
  const [title, tl] = a.auto ? [a.title, 'fr'] : localized(a, 'title');
  const [summary, sl] = a.auto ? [a.summary ?? '', 'fr'] : localized(a, 'summary');
  const [body, bl] = a.auto ? [null, 'fr'] : localized(a, 'body');
  const dirOf = l => l === 'ar' ? 'rtl' : 'ltr';
  const g = o.matches?.find(x => x.id === a.match_id);
  const matchCard = g ? '<button type="button" class="nw-match" data-game="' + esc(g.id) + '"><span>' + o.crest(g.home_team, 'xs') + '<b>' + esc(g.home_team) + '</b></span><strong dir="ltr">' + (o.hideScores && !revealed.has(a.slug) ? '•••' : esc(g.home_score ?? '—') + ' – ' + esc(g.away_score ?? '—')) + '</strong><span><b>' + esc(g.away_team) + '</b>' + o.crest(g.away_team, 'xs') + '</span><small>' + esc(w('sheet')) + ' · J' + esc(g.round_no) + '</small></button>' : '';
  const cover = safeUrl(a.cover_url, true);
  const srcs = (a.sources ?? []).map(u => safeUrl(u)).filter(Boolean);
  const edited = a.published_at && a.updated_at && Date.parse(a.updated_at) - Date.parse(a.published_at) > 3600000;
  const related = list.filter(x => x.slug !== a.slug && ((a.match_id && x.match_id === a.match_id) || (x.team_codes ?? []).some(k => (a.team_codes ?? []).includes(k)))).slice(0, 3);
  return back + '<article class="panel nw-article">' +
    (a.status === 'draft' ? '<p class="notice">' + esc(w('draft')) + '</p>' : '') +
    '<div class="nw-meta"><span class="nw-kind k-' + esc(a.kind) + '">' + esc(kindLabel(a.kind)) + '</span>' + teamsLine(a, o) + '</div>' +
    '<h2 data-no-tr lang="' + tl + '" dir="' + dirOf(tl) + '">' + esc(title) + '</h2>' +
    (summary && sl === tl ? '<p class="nw-lede" data-no-tr lang="' + sl + '" dir="' + dirOf(sl) + '">' + esc(summary) + '</p>' : '') +
    '<p class="nw-by"><span>' + esc(day(a.published_at ?? a.updated_at)) + '</span>' + (a.author ? '<span>' + esc(w('by')) + ' <span data-no-tr>' + esc(a.author) + '</span></span>' : '') + (edited ? '<span>' + esc(w('updated')) + ' ' + esc(day(a.updated_at)) + '</span>' : '') + '</p>' +
    '<p class="nw-origin o-' + esc(a.origin) + '">' + esc(L(ORIGIN[a.origin] ?? ORIGIN.redaction)) + '</p>' +
    (a.correction ? '<p class="nw-correction"><b>' + esc(w('correction')) + ' :</b> <span data-no-tr>' + esc(a.correction) + '</span></p>' : '') +
    (cover ? '<figure class="nw-figure"><img src="' + esc(cover) + '" alt="" referrerpolicy="no-referrer">' + (a.cover_credit ? '<figcaption data-no-tr>' + esc(a.cover_credit) + '</figcaption>' : '') + '</figure>' : '') +
    matchCard + (a.match_id && o.charts ? o.charts(a.match_id) : '') + (a.recap && o.recapCharts ? o.recapCharts(a.recap) : '') +
    (lang !== 'fr' && !a.auto && (tl === 'fr' || bl === 'fr') ? '<p class="notice nw-fallback">' + esc(w('fallback')) + '</p>' : '') +
    '<div class="nw-body" data-no-tr lang="' + bl + '" dir="' + dirOf(bl) + '">' + (a.auto ? (a.html ?? '') : renderBody(body)) + '</div>' +
    (srcs.length ? '<div class="nw-sources"><h3>' + esc(w('sources')) + '</h3><ul>' + srcs.map(u => '<li><a href="' + esc(u) + '" rel="noopener nofollow" target="_blank">' + esc(host(u)) + '</a></li>').join('') + '</ul></div>' : '') +
    '<div class="share-row"><button type="button" class="secondary" data-copy-article="' + esc(a.slug) + '">' + esc(w('copy')) + '</button></div>' +
    '</article>' + (related.length ? '<section class="panel"><h2>' + esc(w('related')) + '</h2><div class="nw-grid">' + related.map(x => card(x, o)).join('') + '</div></section>' : '');
}

// Bloc compact pour la fiche match, la page club et l'accueil ; '' si aucun article ne correspond.
export function newsPanel(o, filter, titleKey, max = 3) {
  const {c, list} = allArticles(o);
  if (c.status !== 'ok') return '';
  const xs = list.filter(filter).slice(0, max);
  if (!xs.length) return '';
  return '<section class="panel news-mini"><div class="panel-head"><h2>' + esc(w(titleKey)) + '</h2><a href="#tab=news" data-goto="news">' + esc(w('allNews')) + '</a></div><div class="nw-grid">' + xs.map(a => card(a, o)).join('') + '</div></section>';
}

// Clics propres à la rubrique (filtres, réessai, affichage malgré les scores masqués, copie du lien).
export function newsClick(e, o) {
  const k = e.target.closest('[data-nkind]');
  if (k) { o.state.nkind = k.dataset.nkind; limit = 13; return true; }
  if (e.target.closest('[data-news-more]')) { limit += 12; return true; }
  if (e.target.closest('[data-news-retry]')) { cache = null; loadNews(); return true; }
  const r = e.target.closest('[data-reveal-article]');
  if (r) { revealed.add(r.dataset.revealArticle); return true; }
  const cp = e.target.closest('[data-copy-article]');
  if (cp) {
    const url = location.origin + location.pathname + '#tab=news&article=' + encodeURIComponent(cp.dataset.copyArticle);
    const done = () => { cp.textContent = w('copied'); setTimeout(() => { if (cp.isConnected) cp.textContent = w('copy'); }, 2000); };
    if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({url}).catch(() => {});
    else navigator.clipboard?.writeText(url).then(done, () => {});
    return false;
  }
  return false;
}

// Filtre club (liste déroulante).
export function newsChange(e, o) {
  if (!e.target.matches?.('[data-nteam]')) return false;
  o.state.nteam = e.target.value; limit = 13; return true;
}
