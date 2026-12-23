// Pages publiques des joueurs, des clubs et du classement de la Pro A, rendues par le serveur (voir pages.js et pageshell.js).
// Mêmes données publiques et mêmes calculs que l'application : feuilles validées pour les joueurs (public/boxscore.js),
// feuilles et résultats externes pour le classement (public/standings.js). Adresses et noms : public/directory.js.
'use strict';
const {SITE, NAME, LANGS, LOCALE, T, esc, https, web, host, dir, day, listPath, jsonLd, publisher, prefix, shell} = require('./pageshell.js');

const W = {
  players: {fr: 'Joueurs de Pro A', ar: 'لاعبو البطولة التونسية Pro A', en: 'Pro A players'},
  table: {fr: 'Classement de la Pro A', ar: 'ترتيب البطولة التونسية Pro A', en: 'Pro A standings'},
  player: {fr: 'Joueur', ar: 'اللاعب', en: 'Player'}, club: {fr: 'Club', ar: 'النادي', en: 'Club'},
  gp: {fr: 'MJ', ar: 'لعب', en: 'GP'}, min: {fr: 'MIN', ar: 'دقائق', en: 'MIN'}, pts: {fr: 'PTS', ar: 'نقاط', en: 'PTS'}, reb: {fr: 'REB', ar: 'متابعات', en: 'REB'}, ast: {fr: 'AST', ar: 'تمريرات', en: 'AST'},
  points: {fr: 'Points', ar: 'النقاط', en: 'Points'}, rebounds: {fr: 'Rebonds', ar: 'المتابعات', en: 'Rebounds'}, assists: {fr: 'Passes décisives', ar: 'التمريرات الحاسمة', en: 'Assists'},
  steals: {fr: 'Interceptions', ar: 'قطع الكرة', en: 'Steals'}, blocks: {fr: 'Contres', ar: 'الصدّات', en: 'Blocks'}, turnovers: {fr: 'Balles perdues', ar: 'الكرات الضائعة', en: 'Turnovers'},
  seconds_played: {fr: 'Minutes', ar: 'الدقائق', en: 'Minutes'}, fg_pct: {fr: 'Adresse aux tirs', ar: 'نسبة التسديد', en: 'Field goal %'}, tp_pct: {fr: 'Adresse à 3 points', ar: 'نسبة الثلاثيات', en: '3-point %'}, ft_pct: {fr: 'Lancers francs', ar: 'نسبة الرميات الحرة', en: 'Free throw %'},
  efficiency: {fr: 'Évaluation', ar: 'التقييم', en: 'Efficiency'}, eff: {fr: 'ÉVAL', ar: 'التقييم', en: 'EFF'},
  averages: {fr: 'Moyennes par match', ar: 'المعدلات في المباراة', en: 'Averages per game'}, stat: {fr: 'Statistique', ar: 'الإحصائية', en: 'Stat'}, value: {fr: 'Moyenne', ar: 'المعدل', en: 'Average'}, rank: {fr: 'Rang', ar: 'المركز', en: 'Rank'},
  log: {fr: 'Match par match', ar: 'مباراة بمباراة', en: 'Game log'}, date: {fr: 'Date', ar: 'التاريخ', en: 'Date'}, opponent: {fr: 'Adversaire', ar: 'المنافس', en: 'Opponent'}, score: {fr: 'Score', ar: 'النتيجة', en: 'Score'},
  games: {fr: 'Matchs', ar: 'المباريات', en: 'Games'}, record: {fr: 'Bilan', ar: 'الحصيلة', en: 'Record'}, scored: {fr: 'Points marqués', ar: 'نقاط مسجلة', en: 'Points scored'}, allowed: {fr: 'Points encaissés', ar: 'نقاط مستقبلة', en: 'Points allowed'},
  profile: {fr: 'Fiche', ar: 'البطاقة', en: 'Profile'}, position: {fr: 'Poste', ar: 'المركز في الملعب', en: 'Position'}, height: {fr: 'Taille', ar: 'الطول', en: 'Height'}, weight: {fr: 'Poids', ar: 'الوزن', en: 'Weight'}, born: {fr: 'Naissance', ar: 'تاريخ الميلاد', en: 'Born'}, nationality: {fr: 'Nationalité', ar: 'الجنسية', en: 'Nationality'},
  city: {fr: 'Ville', ar: 'المدينة', en: 'City'}, founded: {fr: 'Fondation', ar: 'التأسيس', en: 'Founded'}, arena: {fr: 'Salle', ar: 'القاعة', en: 'Arena'}, website: {fr: 'Site officiel', ar: 'الموقع الرسمي', en: 'Official website'}, source: {fr: 'Source', ar: 'المصدر', en: 'Source'},
  teammates: {fr: 'Autres joueurs du club', ar: 'لاعبون آخرون في النادي', en: 'Other players from this club'}, squad: {fr: 'Joueurs et statistiques', ar: 'اللاعبون والإحصائيات', en: 'Players and stats'},
  results: {fr: 'Résultats', ar: 'النتائج', en: 'Results'}, next: {fr: 'Prochains matchs', ar: 'المباريات القادمة', en: 'Next games'}, news: {fr: 'Articles sur le club', ar: 'مقالات عن النادي', en: 'Articles about the club'},
  w: {fr: 'V', ar: 'ف', en: 'W'}, l: {fr: 'D', ar: 'خ', en: 'L'}, pct: {fr: '% V', ar: '% ف', en: 'Win %'}, diff: {fr: 'Écart', ar: 'الفرق', en: 'Diff'}, home: {fr: 'Domicile', ar: 'داخل', en: 'Home'}, away: {fr: 'Extérieur', ar: 'خارج', en: 'Away'},
  round: {fr: 'Journée', ar: 'الجولة', en: 'Round'}, playout: {fr: 'Play-out, journée', ar: 'البلاي أوت، الجولة', en: 'Play-out, round'}, playoffs: {fr: 'Play-offs, journée', ar: 'الأدوار النهائية، الجولة', en: 'Playoffs, round'}, tbc: {fr: 'heure à confirmer', ar: 'التوقيت يؤكد لاحقًا', en: 'time to be confirmed'},
  best: {fr: 'Record de la saison', ar: 'أفضل رصيد هذا الموسم', en: 'Season high'}, topScorer: {fr: 'Meilleur marqueur du club', ar: 'أفضل مسجل في النادي', en: 'Club top scorer'}, scorerRank: {fr: 'Marqueurs de la Pro A', ar: 'ترتيب المسجلين في Pro A', en: 'Pro A scorers'}, zone: {fr: 'Zone play-offs', ar: 'منطقة الأدوار النهائية', en: 'Playoff zone'},
  openPlayer: {fr: 'Analyses et comparaisons', ar: 'تحليلات ومقارنات', en: 'Analysis and comparisons'}, openClub: {fr: 'Toutes les stats du club', ar: 'كل إحصائيات النادي', en: 'All club stats'}, openTable: {fr: 'Classement détaillé', ar: 'الترتيب المفصل', en: 'Detailed standings'},
  copy: {fr: 'Copier le lien', ar: 'نسخ الرابط', en: 'Copy link'}, copied: {fr: 'Lien copié', ar: 'تم نسخ الرابط', en: 'Link copied'}, missing: {fr: 'Page introuvable', ar: 'الصفحة غير موجودة', en: 'Page not found'}, down: {fr: 'Page indisponible pour le moment', ar: 'الصفحة غير متاحة حاليًا', en: 'This page is unavailable right now'},
  sheets: {fr: 'Moyennes calculées sur les feuilles de match officielles vérifiées par HoopSalla : un match sans feuille détaillée n’est pas compté. Rang parmi les joueurs qui ont au moins 3 matchs.', ar: 'تُحسب المعدلات من أوراق المباريات الرسمية التي راجعتها هوب سلة، ولا تُحتسب مباراة بلا ورقة مفصلة. المركز بين اللاعبين الذين خاضوا 3 مباريات على الأقل.', en: 'Averages come from the official box scores checked by HoopSalla: a game without a detailed box score is not counted. Rank among players with at least 3 games.'},
  order: {fr: 'Classement indicatif : pourcentage de victoires, puis écart moyen. Les départages officiels ne sont pas appliqués. Les 6 premiers jouent les play-offs.', ar: 'ترتيب استرشادي: نسبة الانتصارات ثم معدل فارق النقاط. لا تُطبَّق قواعد الفصل الرسمية. يتأهل الستة الأوائل إلى الأدوار النهائية.', en: 'Indicative order: win percentage, then average margin. Official tie-breakers are not applied. The top 6 reach the playoffs.'},
};
// Valeurs des fiches saisies en français : une valeur sans traduction n'est affichée que sur la page française.
const VALUES = {
  Meneur: {ar: 'صانع ألعاب', en: 'Point guard'}, Arrière: {ar: 'مدافع مسدد', en: 'Shooting guard'}, Ailier: {ar: 'جناح', en: 'Small forward'}, 'Ailier fort': {ar: 'جناح قوي', en: 'Power forward'}, Pivot: {ar: 'ارتكاز', en: 'Center'}, 'Ailier / pivot': {ar: 'جناح / ارتكاز', en: 'Forward / center'},
  Tunisienne: {ar: 'تونسية', en: 'Tunisian'},
};
const PLAYOFF_SPOTS = 6, MIN_GAMES = 3;
const value = (v, l) => !v ? '' : l === 'fr' ? v : VALUES[v]?.[l] ?? '';
const num = (n, l, d = 1) => Number.isFinite(n) ? n.toLocaleString(LOCALE[l], {minimumFractionDigits: d, maximumFractionDigits: d}) : '—';
const signed = (n, l) => (n > 0 ? '+' : '') + num(n, l);
const time = s => Number.isFinite(s) ? Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0') : '—';
const short = (iso, l) => iso ? new Date(iso.length > 10 ? iso : iso + 'T12:00:00Z').toLocaleDateString(LOCALE[l], {day: 'numeric', month: 'short', timeZone: 'Africa/Tunis'}) : '';
const nowrap = s => '<span class="lp-date">' + esc(s) + '</span>';
const bdi = s => '<bdi>' + esc(s) + '</bdi>';
const plural = (n, l) => l === 'fr' ? n + (n > 1 ? ' matchs' : ' match') : n + (n === 1 ? ' game' : ' games');
const cells = (tag, xs) => xs.map((x, i) => '<' + tag + (tag === 'th' ? ' scope="col"' : i ? '' : ' class="lp-first"') + '>' + x + '</' + tag + '>').join('');
const table = (heads, rows) => '<div class="table-wrap"><table class="lp-table"><thead><tr>' + cells('th', heads.map(esc)) + '</tr></thead><tbody>' + rows.map(r => '<tr>' + cells('td', r) + '</tr>').join('') + '</tbody></table></div>';
const panel = (title, body) => '<section class="panel"><h2>' + esc(title) + '</h2>' + body + '</section>';
const facts = items => { const xs = items.filter(([, v]) => v); return xs.length ? '<dl class="profile-info">' + xs.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' : ''; };

// Données chargées ({data, profiles, fixtures}) → saison courante, annuaires, classement et joueurs avec leurs moyennes.
function build({data, profiles, fixtures = []}, ui) {
  const season = ui.seasonsOf(data, ui.DEFAULT_COMPETITION)[0], known = new Set(data.matches.map(ui.gameKey));
  const games = [...data.matches.filter(g => g.season_code === season), ...(data.externalResults ?? []).filter(e => e.season_code === season && !known.has(ui.gameKey(e)) && Number.isFinite(e.home_score) && Number.isFinite(e.away_score)).map(e => ({...e, external: true}))];
  const players = ui.playerDirectory(data, profiles.players).map(p => ({...p, stats: ui.stats(p.rows)}));
  return {season, players, clubs: ui.clubDirectory(data, profiles.teams), table: season ? ui.leagueTable(data.teams, games) : [], facts: profiles.facts ?? [], fixtures: fixtures.filter(f => f.season_code === season), rounds: data.rounds ?? [], ui};
}
const clubOf = (x, code) => x.clubs.find(c => c.code === code);
const clubName = (c, l) => l === 'ar' && c?.profile?.name_ar || c?.name || '';
const playerName = (p, l) => l === 'ar' && p.profile?.name_ar || p.name;
const clubLink = (x, code, l, text) => { const c = clubOf(x, code); return c ? '<a href="' + x.ui.clubPath(c.slug, l) + '"' + (text ? ' title="' + esc(clubName(c, l)) + '"' : '') + '>' + bdi(text ?? clubName(c, l)) + '</a>' : bdi(text ?? code); };
const playerLink = (x, p, l) => '<a href="' + x.ui.playerPath(p.slug, l) + '">' + bdi(playerName(p, l)) + '</a>';
const logoOf = c => c?.profile?.logo_rights_ok ? https(c.profile.logo_url) : '';
const crest = (x, c, size) => { const u = logoOf(c), code = c?.code ?? ''; return '<span class="crest ' + size + (u ? '' : ' mono') + '" style="--club:' + x.ui.clubColor(code) + '">' + (u ? '<img class="crest-img" src="' + esc(u) + '" alt="" referrerpolicy="no-referrer">' : esc(code)) + '</span>'; };
const hero = (x, c, {kicker, title, sub, badges = [], stats}) => '<section class="hero-card" style="--club:' + x.ui.clubColor(c?.code) + '">' + crest(x, c, 'xl') + '<div class="hero-main"><p class="hero-kicker">' + kicker + '</p><h1>' + bdi(title) + '</h1>' + (sub ? '<p class="hero-sub">' + sub + '</p>' : '') +
  (badges.length ? '<div class="hero-badges">' + badges.map(b => '<span class="hero-badge">' + b + '</span>').join('') + '</div>' : '') + '</div><div class="hero-stats">' + stats.map(([v, k]) => '<div><strong>' + esc(v) + '</strong><span>' + esc(k) + '</span></div>').join('') + '</div></section>';
const share = (l, href, label) => '<div class="share-row"><button type="button" class="secondary" data-share-page data-done="' + esc(W.copied[l]) + '" hidden>' + esc(W.copy[l]) + '</button><a class="btn-link" href="' + esc(href) + '">' + esc(label) + '</a></div>';
const crumbs = (l, items) => '<nav class="lp-crumbs" aria-label="' + esc({fr: 'Fil d’Ariane', ar: 'مسار التصفح', en: 'Breadcrumb'}[l]) + '">' + items.map(([name, path]) => '<a href="' + path + '">' + bdi(name) + '</a>').join(' › ') + '</nav>';
const breadcrumb = items => ({'@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + path}))});
const view = path => ' data-view="' + esc(path) + '"';
const paths = f => Object.fromEntries(LANGS.map(k => [k, f(k)]));
const roundName = (x, r, l) => { const p = x.ui.playoffRound(x.rounds, x.season, r), o = x.ui.playoutRound(x.rounds, x.season, r); return o ? W.playout[l] + ' ' + o : p ? W.playoffs[l] + ' ' + p : W.round[l] + ' ' + r; };
const sheetLink = (g, text) => g.id == null ? bdi(text) : '<a href="/#tab=game&amp;gameView=detail&amp;team=all&amp;game=' + encodeURIComponent(g.id) + '">' + bdi(text) + '</a>';
const outcome = (g, team, l) => { const home = g.home_team === team, pf = home ? g.home_score : g.away_score, pa = home ? g.away_score : g.home_score; return '<span class="res ' + (pf > pa ? 'w' : 'l') + '">' + esc(W[pf > pa ? 'w' : 'l'][l]) + '</span> ' + sheetLink(g, pf + '–' + pa); };
const opponent = (x, g, team, l) => { const home = g.home_team === team, code = home ? g.away_team : g.home_team; return '<span dir="ltr">' + (home ? 'vs ' : '@ ') + clubLink(x, code, l, code) + '</span>'; };
// Rang d'une moyenne parmi les joueurs de la saison ; les balles perdues ne se classent pas.
function rankOf(x, p, key) {
  const pool = x.players.filter(q => q.season === p.season && q.stats.games >= MIN_GAMES && Number.isFinite(q.stats[key]));
  return pool.includes(p) ? 1 + pool.filter(q => q.stats[key] > p.stats[key]).length : null;
}
// Date du dernier match pris en compte : sert de date de mise à jour dans le plan du site.
const lastGame = rows => rows.map(r => r.played_on).filter(Boolean).sort().at(-1) ?? null;
const clubLast = (x, code) => lastGame((x.table.find(r => r.team === code)?.games ?? []).map(r => r.g));

function sourcesLine(list, l) {
  // Les sources des logos ne concernent pas ces pages : seules Wikipédia et le site du club sont utiles au lecteur.
  const xs = [...new Map((list ?? []).map(web).filter(u => u && /(^|\.)wikipedia\.org$/.test(new URL(u).hostname)).map(u => [u.replace(/%28/g, '(').replace(/%29/g, ')'), u])).values()];
  return xs.length ? '<p class="muted profile-sources">' + esc(W.source[l]) + ' : ' + xs.map(u => '<a href="' + esc(u) + '" rel="noopener nofollow" target="_blank">' + esc(host(u)) + '</a>').join(' · ') + '</p>' : '';
}
// Palmarès, carrière et présentation : rédigés en français seulement.
const story = (x, type, key, bio, l) => l !== 'fr' ? '' : (bio ? '<p>' + esc(bio) + '</p>' : '') + (xs => xs.length ? '<ul>' + xs.map(f => '<li>' + esc(f.label) + (f.source_name && web(f.source_url) ? ' <a class="profile-src" href="' + esc(web(f.source_url)) + '" rel="noopener nofollow" target="_blank">' + esc(f.source_name) + '</a>' : '') + '</li>').join('') + '</ul>' : '')(x.facts.filter(f => f.subject_type === type && f.subject_key === key));

function playerPage(x, p, l) {
  const {ui} = x, s = p.stats, c = clubOf(x, p.team), club = clubName(c, l) || p.team, name = playerName(p, l), path = ui.playerPath(p.slug, l), prof = p.profile ?? {};
  const best = p.rows.filter(r => Number.isFinite(r.points)).sort((a, b) => b.points - a.points)[0], pr = rankOf(x, p, 'points');
  const mates = x.players.filter(q => q !== p && q.team === p.team && q.season === p.season);
  const avg = {pts: num(s.points, l), reb: num(s.reb, l), ast: num(s.assists, l), min: time(s.seconds_played)};
  const title = {fr: name + ' (' + club + ') : stats et matchs ' + p.season, ar: name + ' (' + club + '): الإحصائيات والمباريات ' + p.season, en: name + ' (' + club + '): ' + p.season + ' stats and games'}[l];
  const intro = {
    fr: name + ' (' + club + ') joue en Pro A, le championnat de Tunisie de basket. Saison ' + p.season + ' : ' + avg.pts + ' points, ' + avg.reb + ' rebonds et ' + avg.ast + ' passes décisives de moyenne, sur ' + plural(s.games, l) + '.',
    ar: name + ' لاعب ' + club + ' في البطولة التونسية لكرة السلة (Pro A). موسم ' + p.season + ': معدل النقاط ' + avg.pts + '، المتابعات ' + avg.reb + '، التمريرات الحاسمة ' + avg.ast + '، عدد المباريات ' + s.games + '.',
    en: name + ' plays for ' + club + ' in Pro A, Tunisia’s top basketball league. ' + p.season + ' season: ' + avg.pts + ' points, ' + avg.reb + ' rebounds and ' + avg.ast + ' assists per game, over ' + plural(s.games, l) + '.',
  }[l];
  const badges = [mates.length && mates.every(q => (q.stats.points ?? 0) <= (s.points ?? 0)) ? esc(W.topScorer[l]) : '', pr && pr <= 20 ? esc(W.scorerRank[l]) + ' : <bdi>#' + pr + '</bdi>' : '', best?.points > 0 ? esc(W.best[l]) + ' : <bdi>' + best.points + '</bdi> ' + esc(W.pts[l]) : ''].filter(Boolean);
  const row = (key, text, ranked = true) => { const r = ranked ? rankOf(x, p, key) : null; return [esc(W[key === 'reb' ? 'rebounds' : key][l]), bdi(text), r ? bdi('#' + r) : '—']; };
  const share100 = k => Number.isFinite(s[k]) ? num(s[k], l) + ' %' : '—';
  const sheet = facts([[W.position[l], esc(value(prof.position, l))], [W.height[l], prof.height_cm ? bdi(num(prof.height_cm / 100, l, 2) + ' m') : ''], [W.weight[l], prof.weight_kg ? bdi(prof.weight_kg + ' kg') : ''], [W.born[l], prof.birth_date ? esc(day(prof.birth_date + 'T12:00:00Z', l)) + (prof.birth_place && l !== 'ar' ? ', ' + esc(prof.birth_place) : '') : prof.birth_year ? esc(prof.birth_year) : ''], [W.nationality[l], esc(value(prof.nationality, l))]]);
  const more = sheet + story(x, 'player', p.key, prof.bio, l), trail = [[W.players[l], ui.playersPath(l)], ...(c ? [[club, ui.clubPath(c.slug, l)]] : [])];
  const other = [...new Set([p.name, p.sheetName, prof.name_ar].filter(n => n && n !== name))];
  const body = '<div class="lp"' + view('/joueur/' + p.slug) + '>' + crumbs(l, trail) + hero(x, c, {kicker: clubLink(x, p.team, l) + ' · ' + bdi(p.season), title: name, sub: l === 'ar' && prof.name_ar ? bdi(p.name) : '', badges, stats: [[avg.pts, W.pts[l]], [avg.reb, W.reb[l]], [avg.ast, W.ast[l]], [s.games, W.games[l]]]}) +
    '<p class="lp-intro">' + esc(intro) + '</p>' + share(l, '/#tab=player&team=' + encodeURIComponent(p.team) + '&player=' + encodeURIComponent(p.team + ':' + p.key), W.openPlayer[l]) +
    panel(W.averages[l] + ' · ' + p.season, table([W.stat[l], W.value[l], W.rank[l]], [row('points', avg.pts), row('reb', avg.reb), row('assists', avg.ast), row('steals', num(s.steals, l)), row('blocks', num(s.blocks, l)), row('turnovers', num(s.turnovers, l), false), row('efficiency', num(s.efficiency, l)), row('seconds_played', avg.min, false), row('fg_pct', share100('fg_pct'), false), row('tp_pct', share100('tp_pct'), false), row('ft_pct', share100('ft_pct'), false)].filter(q => !/^<bdi>—/.test(q[1]))) + '<p class="muted">' + esc(W.sheets[l]) + '</p>') +
    panel(W.log[l], table([W.date[l], W.opponent[l], W.score[l], W.min[l], W.pts[l], W.reb[l], W.ast[l], W.eff[l]], p.rows.slice().reverse().map(r => [nowrap(short(r.game.played_on, l)), opponent(x, r.game, r.team_code, l), outcome(r.game, r.team_code, l), time(r.seconds_played), ...[r.points, ui.add(r.off_rebounds, r.def_rebounds), r.assists, r.efficiency].map(v => bdi(v ?? '—'))]))) +
    (more ? panel(W.profile[l], more + sourcesLine(prof.sources, l)) : '') +
    (mates.length ? panel(W.teammates[l], '<ul class="lp-links">' + mates.map(q => '<li>' + playerLink(x, q, l) + '</li>').join('') + '</ul>') : '') + '</div>';
  const head = jsonLd({'@context': 'https://schema.org', '@graph': [
    {'@type': 'ProfilePage', '@id': SITE + path + '#page', url: SITE + path, inLanguage: l, ...(lastGame(p.rows.map(r => r.game)) ? {dateModified: lastGame(p.rows.map(r => r.game))} : {}), publisher,
      mainEntity: {'@type': 'Person', name, ...(other.length ? {alternateName: other} : {}), url: SITE + path, description: intro, jobTitle: {fr: 'Joueur de basket', ar: 'لاعب كرة سلة', en: 'Basketball player'}[l],
        ...(prof.birth_date ? {birthDate: prof.birth_date} : {}), ...(prof.height_cm ? {height: {'@type': 'QuantitativeValue', value: prof.height_cm, unitCode: 'CMT'}} : {}), ...((prof.sources ?? []).some(u => /wikipedia\.org/.test(u)) ? {sameAs: prof.sources.filter(u => web(u) && /wikipedia\.org/.test(u))} : {}),
        ...(c ? {memberOf: {'@type': 'SportsTeam', name: club, sport: 'Basketball', url: SITE + ui.clubPath(c.slug, l)}} : {})}},
    breadcrumb([[NAME, '/'], ...trail, [name, path]])]});
  return shell({l, title, description: intro, path, paths: paths(k => ui.playerPath(p.slug, k)), type: 'profile', head, body});
}

function clubPage(x, c, l, {articles, listCard}) {
  const {ui} = x, name = clubName(c, l), path = ui.clubPath(c.slug, l), i = x.table.findIndex(r => r.team === c.code), r = x.table[i], prof = c.profile ?? {};
  const squad = x.players.map(p => ({p, rows: p.rows.filter(q => q.team_code === c.code)})).filter(q => q.rows.length && q.p.season === c.season).map(q => ({p: q.p, s: ui.stats(q.rows)})).sort((a, b) => (b.s.points ?? 0) - (a.s.points ?? 0));
  const next = x.fixtures.filter(f => (f.home_team === c.code || f.away_team === c.code) && Date.parse(f.tipoff_at) > x.now).sort((a, b) => a.tipoff_at.localeCompare(b.tipoff_at)).slice(0, 5);
  const title = {fr: name + ' basket : joueurs, résultats et classement ' + c.season, ar: name + ' لكرة السلة: اللاعبون والنتائج والترتيب ' + c.season, en: name + ' basketball: players, results and standings ' + c.season}[l];
  const intro = r && {
    fr: name + ' (' + c.code + ') occupe la ' + (i ? i + 1 + 'e' : '1re') + ' place de la Pro A tunisienne de basket ' + c.season + ' : ' + r.w + (r.w > 1 ? ' victoires' : ' victoire') + ', ' + r.l + (r.l > 1 ? ' défaites' : ' défaite') + ', ' + num(r.pf, l) + ' points marqués et ' + num(r.pa, l) + ' encaissés par match.',
    ar: name + ' (' + c.code + ') في المركز ' + (i + 1) + ' في البطولة التونسية لكرة السلة (Pro A) ' + c.season + ': الانتصارات ' + r.w + '، الهزائم ' + r.l + '، معدل النقاط المسجلة ' + num(r.pf, l) + ' والمستقبلة ' + num(r.pa, l) + '.',
    en: name + ' (' + c.code + ') are #' + (i + 1) + ' in the ' + c.season + ' Tunisian Pro A basketball league: ' + r.w + (r.w === 1 ? ' win' : ' wins') + ', ' + r.l + (r.l === 1 ? ' loss' : ' losses') + ', ' + num(r.pf, l) + ' points scored and ' + num(r.pa, l) + ' allowed per game.',
  }[l] || title;
  const site = web(prof.website), wiki = web(prof.wikipedia_url);
  const sheet = facts([[W.city[l], l === 'ar' ? '' : esc(prof.city)], [W.founded[l], esc(prof.founded_year)], [W.arena[l], l === 'fr' ? esc(prof.arena) : ''], [W.website[l], site ? '<a href="' + esc(site) + '" rel="noopener" target="_blank">' + esc(host(site)) + '</a>' : '']]);
  const more = sheet + story(x, 'team', c.code, prof.bio, l), related = articles.filter(a => (a.team_codes ?? []).includes(c.code)).slice(0, 3), trail = [[W.table[l], ui.tablePath(l)]];
  const when = f => { const d = new Date(f.tipoff_at); return esc(d.toLocaleDateString(LOCALE[l], {weekday: 'short', day: 'numeric', month: 'long', timeZone: 'Africa/Tunis'})) + ' · ' + (f.time_tbc ? esc(W.tbc[l]) : bdi(d.toLocaleTimeString(LOCALE[l], {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Tunis'}))); };
  const body = '<div class="lp"' + view('/club/' + c.slug) + '>' + crumbs(l, trail) + hero(x, c, {kicker: 'Pro A · ' + bdi(c.season), title: name, sub: l === 'ar' && prof.name_ar ? bdi(c.name) : '', badges: r ? [esc(W.rank[l]) + ' <bdi>#' + (i + 1) + '</bdi>', ...(i < PLAYOFF_SPOTS && x.table.length > PLAYOFF_SPOTS ? [esc(W.zone[l])] : [])] : [], stats: r ? [[r.w + '-' + r.l, W.record[l]], [num(r.pf, l), W.scored[l]], [num(r.pa, l), W.allowed[l]], [signed(r.diff, l), W.diff[l]]] : []}) +
    '<p class="lp-intro">' + esc(intro) + '</p>' + share(l, '/#tab=team&team=' + encodeURIComponent(c.code), W.openClub[l]) +
    (next.length ? panel(W.next[l], '<ul class="lp-next">' + next.map(f => '<li><span class="muted">' + when(f) + ' · ' + esc(roundName(x, f.round_no, l)) + '</span><b>' + clubLink(x, f.home_team, l) + ' – ' + clubLink(x, f.away_team, l) + '</b></li>').join('') + '</ul>') : '') +
    (squad.length ? panel(W.squad[l] + ' · ' + c.season, table([W.player[l], W.gp[l], W.min[l], W.pts[l], W.reb[l], W.ast[l]], squad.map(({p, s}) => [playerLink(x, p, l), s.games, time(s.seconds_played), num(s.points, l), num(s.reb, l), num(s.assists, l)])) + '<p class="muted">' + esc(W.sheets[l].split(l === 'ar' ? ' المركز بين' : l === 'fr' ? ' Rang parmi' : ' Rank among')[0]) + '</p>') : '') +
    (r ? panel(W.results[l], table([W.date[l], W.opponent[l], W.score[l]], r.games.slice().reverse().map(({g}) => [g.played_on ? nowrap(short(g.played_on, l)) : esc(roundName(x, g.round_no, l)), opponent(x, g, c.code, l), outcome(g, c.code, l)]))) : '') +
    (more ? panel(W.profile[l], more + sourcesLine([...(prof.sources ?? []), wiki].filter(Boolean), l)) : '') +
    (related.length ? panel(W.news[l], '<div class="nw-grid">' + related.map(a => listCard(a, l, ui)).join('') + '</div>') : '') + '</div>';
  const head = jsonLd({'@context': 'https://schema.org', '@graph': [
    {'@type': 'SportsTeam', '@id': SITE + path + '#club', name, alternateName: [...new Set([c.code, c.name, prof.name_ar].filter(n => n && n !== name))], sport: 'Basketball', url: SITE + path, description: intro, ...(logoOf(c) ? {logo: logoOf(c)} : {}), ...(prof.city ? {location: {'@type': 'Place', name: prof.city}} : {}), ...(prof.founded_year ? {foundingDate: String(prof.founded_year)} : {}), ...([site, wiki].some(Boolean) ? {sameAs: [site, wiki].filter(Boolean)} : {}),
      memberOf: {'@type': 'SportsOrganization', name: 'Championnat Pro A (Tunisie)'}, athlete: squad.map(({p}) => ({'@type': 'Person', name: playerName(p, l), url: SITE + ui.playerPath(p.slug, l)}))},
    breadcrumb([[NAME, '/'], ...trail, [name, path]])]});
  return shell({l, title, description: intro, path, paths: paths(k => ui.clubPath(c.slug, k)), head, body});
}

function playersPage(x, l) {
  const {ui} = x, title = W.players[l] + ' ' + x.season;
  const description = {fr: 'Les joueurs du championnat de Tunisie de basket (Pro A) ' + x.season + ', club par club : points, rebonds, passes et tous leurs matchs.', ar: 'لاعبو البطولة التونسية لكرة السلة (Pro A) ' + x.season + ' حسب النادي: النقاط والمتابعات والتمريرات وكل المباريات.', en: 'Players of the ' + x.season + ' Tunisian basketball league (Pro A), club by club: points, rebounds, assists and every game.'}[l];
  const body = '<div class="lp"' + view('/joueurs/liste') + '><h1>' + esc(title) + '</h1><p class="lp-intro">' + esc(description) + '</p>' + x.clubs.map(c => {
    const list = x.players.filter(p => p.team === c.code && p.season === x.season); if (!list.length) return '';
    return '<section class="panel"><h2>' + clubLink(x, c.code, l) + '</h2><ul class="lp-links">' + list.map(p => '<li>' + playerLink(x, p, l) + ' <small>' + bdi(num(p.stats.points, l)) + ' ' + esc(W.pts[l]) + '</small></li>').join('') + '</ul></section>';
  }).join('') + '</div>';
  return shell({l, title, description, path: ui.playersPath(l), paths: paths(ui.playersPath), head: jsonLd({'@context': 'https://schema.org', ...breadcrumb([[NAME, '/'], [W.players[l], ui.playersPath(l)]])}), body});
}

function tablePage(x, l) {
  const {ui} = x, lead = x.table[0], first = lead ? clubName(clubOf(x, lead.team), l) || lead.team : '';
  const title = {fr: 'Classement Pro A ' + x.season + ' : basket Tunisie', ar: 'ترتيب البطولة التونسية لكرة السلة Pro A ' + x.season, en: 'Tunisian Pro A basketball standings ' + x.season}[l];
  const description = {fr: 'Classement du championnat de Tunisie de basket (Pro A) ' + x.season + ' : victoires, défaites, points marqués et encaissés de chaque club.' + (lead ? ' En tête : ' + first + ' (' + lead.w + '-' + lead.l + ').' : ''), ar: 'ترتيب البطولة التونسية لكرة السلة (Pro A) ' + x.season + ': الانتصارات والهزائم والنقاط لكل نادٍ.' + (lead ? ' المتصدر: ' + first + ' (' + lead.w + '-' + lead.l + ').' : ''), en: x.season + ' Tunisian basketball league (Pro A) standings: wins, losses, points scored and allowed for every club.' + (lead ? ' Leaders: ' + first + ' (' + lead.w + '-' + lead.l + ').' : '')}[l];
  const body = '<div class="lp"' + view('/classement/page') + '><h1>' + esc(title) + '</h1><p class="lp-intro">' + esc(description) + '</p><section class="panel">' +
    table([W.club[l], W.gp[l], W.w[l], W.l[l], W.pct[l], W.scored[l], W.allowed[l], W.diff[l], W.home[l], W.away[l]], x.table.map((r, i) => ['<span class="rk">' + (i + 1) + '</span> ' + clubLink(x, r.team, l), r.gp, r.w, r.l, bdi(num(100 * r.pct, l, 0) + ' %'), num(r.pf, l), num(r.pa, l), bdi(signed(r.diff, l)), bdi(r.home), bdi(r.away)])) +
    '<p class="muted">' + esc(W.order[l]) + '</p></section>' + share(l, '/#tab=standings', W.openTable[l]) + '<p><a href="' + ui.playersPath(l) + '">' + esc(W.players[l]) + '</a> · <a href="' + listPath(l) + '">' + esc(T.list[l]) + '</a></p></div>';
  return shell({l, title, description, path: ui.tablePath(l), paths: paths(ui.tablePath), head: jsonLd({'@context': 'https://schema.org', ...breadcrumb([[NAME, '/'], [W.table[l], ui.tablePath(l)]])}), body});
}

const messagePage = (key, l) => shell({l, title: W[key][l], noindex: true, body: '<section class="panel"><h1>' + esc(W[key][l]) + '</h1><p><a href="' + prefix(l) + '/joueurs">' + esc(W.players[l]) + '</a> · <a href="' + prefix(l) + '/classement">' + esc(W.table[l]) + '</a> · <a href="/">' + esc(T.open[l]) + '</a></p></section>'});

// Adresses à mettre dans le plan du site : [{paths: {fr, ar, en}, last}].
function entries(x) {
  const {ui} = x, latest = x.table.length ? lastGame(x.table.flatMap(r => r.games.map(q => q.g))) : null;
  return [{paths: paths(ui.tablePath), last: latest}, {paths: paths(ui.playersPath), last: latest}, ...x.clubs.map(c => ({paths: paths(k => ui.clubPath(c.slug, k)), last: clubLast(x, c.code)})), ...x.players.map(p => ({paths: paths(k => ui.playerPath(p.slug, k)), last: lastGame(p.rows.map(r => r.game))}))];
}

const PAGES = ['player', 'club', 'players', 'table'];
// Demande → [statut, type, corps, adresse de redirection]. source : {data, profiles, fixtures} ; extra : {articles, listCard}.
function handle({page, slug}, l, source, ui, extra, now = Date.now()) {
  const HTML = 'text/html; charset=utf-8', x = {...build(source, ui), now};
  if (page === 'players') return [200, HTML, playersPage(x, l)];
  if (page === 'table') return [200, HTML, tablePage(x, l)];
  const found = ui.findPage(page === 'player' ? x.players : x.clubs, String(slug ?? ''));
  if (!found) return [404, HTML, messagePage('missing', l)];
  if (found.moved) return [301, HTML, '', (page === 'player' ? ui.playerPath : ui.clubPath)(found.entry.slug, l)];
  return [200, HTML, page === 'player' ? playerPage(x, found.entry, l) : clubPage(x, found.entry, l, extra)];
}

module.exports = {PAGES, build, entries, handle, messagePage};
