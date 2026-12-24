// Bilan de journée en article : chiffres clés, meilleures performances, graphiques et texte FR/AR/EN,
// à partir des feuilles de match validées d'une journée (faits de matchstory.js). Fonctions pures, testées
// dans tests/unit.mjs : une valeur absente des feuilles n'apparaît pas (jamais remplacée par zéro).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fin = x => Number.isFinite(x);
const sum = xs => xs.reduce((s, x) => s + x, 0);
const r1 = x => Math.round(x * 10) / 10;
const n1 = (x, l) => { const s = String(r1(x)); return l === 'fr' ? s.replace('.', ',') : s; };
const pct = (m, a) => a > 0 ? 100 * m / a : null;

// Faits d'une journée. facts : matchFacts() des matchs validés de la journée ; games : tous les matchs de la
// journée (avec ou sans feuille, programmés compris) ; season : matchs de la saison, pour le classement après la journée.
export function roundFacts(round, facts, games = [], season = []) {
  const fs = facts.filter(Boolean).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.home.localeCompare(b.home));
  if (fs.length < 2) return null;
  const pts = fs.map(f => f.hs + f.as);
  const teams = fs.flatMap(f => [f.home, f.away].map(c => ({...f.teams[c], code: c, opp: c === f.home ? f.away : f.home, won: c === f.winner, f})).filter(t => fin(t.pts)));
  const shoot = k => { const m = sum(teams.map(t => t[k])), a = sum(teams.map(t => t[k + 'a'])); return teams.every(t => fin(t[k]) && fin(t[k + 'a'])) ? pct(m, a) : null; };
  const best = (k, min = 0) => teams.filter(t => fin(t[k]) && (min ? (t[k.replace('_pct', 'a')] ?? 0) >= min : true)).sort((a, b) => b[k] - a[k])[0] ?? null;
  const players = fs.flatMap(f => f.players.map(p => ({...p, opp: p.team === f.home ? f.away : f.home, won: p.team === f.winner})));
  const top = (k, n = 1) => players.filter(p => fin(p[k])).sort((a, b) => b[k] - a[k] || (b.eval ?? -99) - (a.eval ?? -99)).slice(0, n);
  const closest = fs.reduce((a, b) => b.margin < a.margin ? b : a), biggest = fs.reduce((a, b) => b.margin > a.margin ? b : a);
  const comebacks = fs.filter(f => f.quarters && (() => { const w = f.homeWon ? 0 : 1, h = f.quarters.slice(0, 2).reduce((s, q) => [s[0] + q[w], s[1] + q[1 - w]], [0, 0]); return h[0] < h[1]; })());
  // Classement après la journée : matchs de la saison joués jusqu'à cette journée.
  const last = fs.at(-1).date, upto = season.filter(g => fin(g.home_score) && fin(g.away_score) && g.home_score !== g.away_score && (g.round_no ?? 0) <= round && (!last || !g.played_on || g.played_on <= last));
  const table = new Map();
  for (const g of upto) for (const [c, me, op] of [[g.home_team, g.home_score, g.away_score], [g.away_team, g.away_score, g.home_score]]) {
    const r = table.get(c) ?? {code: c, w: 0, l: 0, diff: 0}; if (me > op) r.w++; else r.l++; r.diff += me - op; table.set(c, r);
  }
  const standings = [...table.values()].sort((a, b) => b.w - a.w || a.l - b.l || b.diff - a.diff);
  const leader = standings[0] && standings.filter(r => r.w === standings[0].w && r.l === standings[0].l);
  return {
    round, season: fs[0].season, date: last, games: fs, played: games.filter(g => fin(g.home_score)).length || fs.length,
    points: sum(pts), ppg: sum(pts) / fs.length, margin: sum(fs.map(f => f.margin)) / fs.length,
    homeWins: fs.filter(f => f.homeWon).length, closest, biggest, comebacks,
    fg3: shoot('fg3'), fg2: shoot('fg2'), ft: shoot('ft'),
    bestOffense: best('pts'), best3: best('fg3_pct', 10), bestReb: best('reb'), fewestTov: teams.filter(t => fin(t.tov)).sort((a, b) => a.tov - b.tov)[0] ?? null,
    mvp: top('eval')[0] ?? null, scorer: top('pts')[0] ?? null, rebounder: top('reb')[0] ?? null, passer: top('ast')[0] ?? null,
    five: top('eval', 5), leader: leader?.length ? leader : null, standings,
  };
}

// Titre d'un bilan : les play-offs et le play-out ont leur propre numérotation (r.phase et r.no, fournis par l'appelant).
const PHASE = {playoffs: {fr: 'Play-offs, journée ', ar: 'الأدوار النهائية، الجولة ', en: 'Playoffs, round '}, playout: {fr: 'Play-out, journée ', ar: 'البلاي أوت، الجولة ', en: 'Play-out, round '}};
const titled = (r, l, head) => PHASE[r.phase] ? PHASE[r.phase][l] + r.no + (l === 'fr' ? ' : ' : ': ') + head : W.title[l](r.round, head);
const W = {
  title: {fr: (r, x) => 'Journée ' + r + ' : ' + x, ar: (r, x) => 'الجولة ' + r + ': ' + x, en: (r, x) => 'Matchday ' + r + ': ' + x},
};
const line = (p, l) => [[p.pts, {fr: 'pts', ar: 'نقطة', en: 'pts'}], [p.reb, {fr: 'rbds', ar: 'متابعة', en: 'reb'}], [p.ast, {fr: 'pd', ar: 'تمريرة حاسمة', en: 'ast'}]]
  .filter(([v]) => fin(v)).map(([v, u]) => v + ' ' + u[l]).join(l === 'ar' ? ' و' : ', ');
const sc = f => f.winner + ' ' + f.ws + '-' + f.ls + ' ' + f.loser;

// Accroche du titre : plusieurs angles possibles selon la journée (final serré, large victoire, joueur, leader, retournement),
// choisis de façon stable par journée pour que deux bilans successifs ne se ressemblent pas.
export function roundHeadline(r) {
  const c = [], lead = r.leader, mvp = r.mvp, cb = r.comebacks?.[0];
  const and = {fr: ' et ', ar: ' و', en: ' and '};
  if (r.closest.margin <= 3) c.push({t: 'closest', fr: 'un final serré entre ' + r.closest.winner + ' et ' + r.closest.loser, ar: 'نهاية مثيرة بين ' + r.closest.winner + ' و' + r.closest.loser, en: 'a tight finish between ' + r.closest.winner + ' and ' + r.closest.loser});
  if (r.biggest.margin >= 20) c.push({t: 'biggest', fr: 'large victoire de ' + r.biggest.winner, ar: 'فوز عريض لـ' + r.biggest.winner, en: 'a big win for ' + r.biggest.winner});
  if (mvp) c.push({t: 'mvp', fr: mvp.name + ' brille', ar: 'تألّق ' + mvp.name, en: mvp.name + ' shines'});
  if (r.scorer && r.scorer !== mvp && r.scorer.pts >= 25) c.push({t: 'scorer', fr: r.scorer.name + ' et ses ' + r.scorer.pts + ' points', ar: r.scorer.pts + ' نقطة لـ' + r.scorer.name, en: r.scorer.pts + ' points for ' + r.scorer.name});
  if (cb) c.push({t: 'comeback', fr: 'le retour gagnant de ' + cb.winner, ar: 'عودة ' + cb.winner + ' الرابحة', en: cb.winner + ' come back to win'});
  if (lead?.length === 1) c.push({t: 'leader', fr: lead[0].code + ' garde la main', ar: lead[0].code + ' يحافظ على الصدارة', en: lead[0].code + ' stay on top'});
  if (lead?.length > 1) c.push({t: 'leader', fr: 'la tête partagée entre ' + lead.map(x => x.code).join(and.fr), ar: 'صدارة مشتركة بين ' + lead.map(x => x.code).join(and.ar), en: 'a shared lead for ' + lead.map(x => x.code).join(and.en)});
  if (fin(r.ppg) && r.ppg >= 160) c.push({t: 'offense', fr: 'une journée offensive', ar: 'جولة هجومية', en: 'an offensive matchday'});
  // Rotation par numéro de journée sur un ordre fixe d'angles : deux bilans consécutifs changent d'angle quand c'est possible.
  const order = ['closest', 'biggest', 'mvp', 'scorer', 'comeback', 'leader', 'offense'];
  for (let i = 0; i < order.length; i++) { const x = c.find(y => y.t === order[(Number(r.round) + i) % order.length]); if (x) return x; }
  return {fr: 'le bilan', ar: 'الحصيلة', en: 'the review'};
}

// Article du bilan en trois langues (Markdown simple rendu par news.js).
export function writeRoundAnalysis(r) {
  const out = {}, n = r.games.length, mvp = r.mvp, lead = r.leader;
  const leadTxt = l => lead ? lead.map(x => x.code).join(l === 'ar' ? ' و' : l === 'en' ? ' and ' : ' et ') : '';
  // Français
  {
    const head = roundHeadline(r).fr;
    const b = ['## Les résultats', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (match serré)' : '')), ''];
    b.push('## Les chiffres clés', '');
    b.push('- **' + n1(r.ppg, 'fr') + ' points** par match en moyenne (' + r.points + ' au total sur ' + n + ' matchs).');
    b.push('- Écart moyen : **' + n1(r.margin, 'fr') + ' points**. Victoires à domicile : **' + r.homeWins + ' sur ' + n + '**.');
    if (fin(r.fg3)) b.push('- Adresse à trois points sur la journée : **' + n1(r.fg3, 'fr') + ' %**' + (fin(r.fg2) ? ', à deux points : ' + n1(r.fg2, 'fr') + ' %' : '') + (fin(r.ft) ? ', aux lancers francs : ' + n1(r.ft, 'fr') + ' %' : '') + '.');
    b.push('- Match le plus serré : **' + sc(r.closest) + '** (' + r.closest.margin + ' pt' + (r.closest.margin > 1 ? 's' : '') + '). Plus large victoire : **' + sc(r.biggest) + '** (+' + r.biggest.margin + ').');
    if (r.comebacks.length) b.push('- Retournement' + (r.comebacks.length > 1 ? 's' : '') + ' : ' + r.comebacks.map(f => f.winner + ', mené à la pause, bat ' + f.loser).join(' ; ') + '.');
    b.push('', '## Les équipes', '');
    if (r.bestOffense) b.push('- Meilleure attaque : **' + r.bestOffense.code + '** avec ' + r.bestOffense.pts + ' points contre ' + r.bestOffense.opp + '.');
    if (r.best3) b.push('- Plus adroit à trois points : **' + r.best3.code + '** (' + r.best3.fg3 + '/' + r.best3.fg3a + ', ' + n1(r.best3.fg3_pct, 'fr') + ' %).');
    if (r.bestReb) b.push('- Maître du rebond : **' + r.bestReb.code + '** (' + r.bestReb.reb + ' rebonds).');
    if (r.fewestTov) b.push('- Le plus soigneux : **' + r.fewestTov.code + '** (' + r.fewestTov.tov + ' balles perdues seulement).');
    if (r.five.length) {
      b.push('', '## Les hommes de la journée', '');
      if (mvp) b.push('Meilleure évaluation : **' + mvp.name + '** (' + mvp.team + ', ' + mvp.eval + ' d’évaluation) avec ' + line(mvp, 'fr') + (mvp.won ? ', dans une victoire contre ' : ', malgré la défaite contre ') + mvp.opp + '.', '');
      if (r.scorer && r.scorer !== mvp) b.push('Meilleur marqueur : **' + r.scorer.name + '** (' + r.scorer.team + ', ' + r.scorer.pts + ' points).', '');
      b.push('Le cinq de la journée (évaluation FIBA) :', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + ') : ' + p.eval + ' d’éval., ' + line(p, 'fr')));
    }
    if (lead) b.push('', '## Au classement', '', (lead.length > 1 ? leadTxt('fr') + ' partagent la tête' : leadTxt('fr') + ' est en tête') + ' avec ' + lead[0].w + ' victoire' + (lead[0].w > 1 ? 's' : '') + ' et ' + lead[0].l + ' défaite' + (lead[0].l > 1 ? 's' : '') + ' après cette journée.');
    if (r.played > n) b.push('', '*Bilan provisoire : ' + n + ' matchs analysés sur ' + r.played + ' joués dans la journée. Il se complète automatiquement après chaque match.*');
    out.fr = {title: titled(r, 'fr', head), summary: n + ' matchs, ' + n1(r.ppg, 'fr') + ' points par match' + (mvp ? ', ' + mvp.name + ' (' + mvp.team + ') meilleure évaluation avec ' + mvp.eval : '') + '. Résultats, chiffres clés et cinq de la journée.', body: b.join('\n')};
  }
  // Arabe
  {
    const head = roundHeadline(r).ar;
    const b = ['## النتائج', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (مباراة متقاربة)' : '')), ''];
    b.push('## أرقام الجولة', '');
    b.push('- **' + n1(r.ppg, 'ar') + ' نقطة** في المباراة كمعدّل (' + r.points + ' نقطة في ' + n + ' مباريات).');
    b.push('- معدّل الفارق: **' + n1(r.margin, 'ar') + ' نقطة**. انتصارات على الميدان: **' + r.homeWins + ' من ' + n + '**.');
    if (fin(r.fg3)) b.push('- نسبة الثلاثيات في الجولة: **' + n1(r.fg3, 'ar') + ' %**' + (fin(r.fg2) ? '، والثنائيات: ' + n1(r.fg2, 'ar') + ' %' : '') + (fin(r.ft) ? '، والرميات الحرة: ' + n1(r.ft, 'ar') + ' %' : '') + '.');
    b.push('- أكثر المباريات تقاربًا: **' + sc(r.closest) + '** (' + r.closest.margin + ' نقطة). أكبر فوز: **' + sc(r.biggest) + '** (+' + r.biggest.margin + ').');
    if (r.comebacks.length) b.push('- عودة في النتيجة: ' + r.comebacks.map(f => f.winner + ' كان متأخرًا في الاستراحة وفاز على ' + f.loser).join('؛ ') + '.');
    b.push('', '## الفرق', '');
    if (r.bestOffense) b.push('- أفضل هجوم: **' + r.bestOffense.code + '** بـ' + r.bestOffense.pts + ' نقطة أمام ' + r.bestOffense.opp + '.');
    if (r.best3) b.push('- الأدقّ في الثلاثيات: **' + r.best3.code + '** (' + r.best3.fg3 + '/' + r.best3.fg3a + '، ' + n1(r.best3.fg3_pct, 'ar') + ' %).');
    if (r.bestReb) b.push('- سيّد المتابعات: **' + r.bestReb.code + '** (' + r.bestReb.reb + ' متابعة).');
    if (r.fewestTov) b.push('- الأقلّ إضاعة للكرة: **' + r.fewestTov.code + '** (' + r.fewestTov.tov + ' كرات ضائعة فقط).');
    if (r.five.length) {
      b.push('', '## نجوم الجولة', '');
      if (mvp) b.push('أفضل تقييم: **' + mvp.name + '** (' + mvp.team + '، تقييم ' + mvp.eval + ') بـ' + line(mvp, 'ar') + (mvp.won ? '، في فوز على ' : '، رغم الهزيمة أمام ') + mvp.opp + '.', '');
      if (r.scorer && r.scorer !== mvp) b.push('أفضل مسجّل: **' + r.scorer.name + '** (' + r.scorer.team + '، ' + r.scorer.pts + ' نقطة).', '');
      b.push('التشكيلة المثالية للجولة (تقييم FIBA):', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + '): تقييم ' + p.eval + '، ' + line(p, 'ar')));
    }
    if (lead) b.push('', '## في الترتيب', '', (lead.length > 1 ? 'يتقاسم ' + leadTxt('ar') + ' الصدارة' : 'يتصدّر ' + leadTxt('ar') + ' الترتيب') + ' بـ' + lead[0].w + ' انتصارات و' + lead[0].l + ' هزائم بعد هذه الجولة.');
    if (r.played > n) b.push('', '*حصيلة مؤقتة: ' + n + ' مباريات محلَّلة من أصل ' + r.played + ' مباريات في الجولة. تُستكمل آليًا بعد كل مباراة.*');
    out.ar = {title: titled(r, 'ar', head), summary: n + ' مباريات، ' + n1(r.ppg, 'ar') + ' نقطة في المباراة' + (mvp ? '، وصاحب أفضل تقييم هو ' + mvp.name + ' (' + mvp.team + ') بـ' + mvp.eval : '') + '. النتائج والأرقام والتشكيلة المثالية.', body: b.join('\n')};
  }
  // Anglais
  {
    const head = roundHeadline(r).en;
    const b = ['## Results', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (close game)' : '')), ''];
    b.push('## Key numbers', '');
    b.push('- **' + n1(r.ppg, 'en') + ' points** per game on average (' + r.points + ' in ' + n + ' games).');
    b.push('- Average margin: **' + n1(r.margin, 'en') + ' points**. Home wins: **' + r.homeWins + ' of ' + n + '**.');
    if (fin(r.fg3)) b.push('- Three-point shooting across the matchday: **' + n1(r.fg3, 'en') + '%**' + (fin(r.fg2) ? ', two-point: ' + n1(r.fg2, 'en') + '%' : '') + (fin(r.ft) ? ', free throws: ' + n1(r.ft, 'en') + '%' : '') + '.');
    b.push('- Closest game: **' + sc(r.closest) + '** (' + r.closest.margin + ' pt' + (r.closest.margin > 1 ? 's' : '') + '). Biggest win: **' + sc(r.biggest) + '** (+' + r.biggest.margin + ').');
    if (r.comebacks.length) b.push('- Comeback' + (r.comebacks.length > 1 ? 's' : '') + ': ' + r.comebacks.map(f => f.winner + ' trailed at halftime and beat ' + f.loser).join('; ') + '.');
    b.push('', '## Teams', '');
    if (r.bestOffense) b.push('- Best offense: **' + r.bestOffense.code + '** with ' + r.bestOffense.pts + ' points against ' + r.bestOffense.opp + '.');
    if (r.best3) b.push('- Sharpest from three: **' + r.best3.code + '** (' + r.best3.fg3 + '/' + r.best3.fg3a + ', ' + n1(r.best3.fg3_pct, 'en') + '%).');
    if (r.bestReb) b.push('- Owned the glass: **' + r.bestReb.code + '** (' + r.bestReb.reb + ' rebounds).');
    if (r.fewestTov) b.push('- Most careful: **' + r.fewestTov.code + '** (only ' + r.fewestTov.tov + ' turnovers).');
    if (r.five.length) {
      b.push('', '## Players of the matchday', '');
      if (mvp) b.push('Top efficiency: **' + mvp.name + '** (' + mvp.team + ', ' + mvp.eval + ' efficiency) with ' + line(mvp, 'en') + (mvp.won ? ' in a win over ' : ' despite the loss to ') + mvp.opp + '.', '');
      if (r.scorer && r.scorer !== mvp) b.push('Top scorer: **' + r.scorer.name + '** (' + r.scorer.team + ', ' + r.scorer.pts + ' points).', '');
      b.push('Team of the matchday (FIBA efficiency):', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + '): ' + p.eval + ' eff., ' + line(p, 'en')));
    }
    if (lead) b.push('', '## Standings', '', leadTxt('en') + (lead.length > 1 ? ' share the lead' : ' lead the table') + ' at ' + lead[0].w + '-' + lead[0].l + ' after this matchday.');
    if (r.played > n) b.push('', '*Provisional review: ' + n + ' games analysed out of ' + r.played + ' played this matchday. It updates automatically after each game.*');
    out.en = {title: titled(r, 'en', head), summary: n + ' games, ' + n1(r.ppg, 'en') + ' points per game' + (mvp ? ', ' + mvp.name + ' (' + mvp.team + ') top efficiency at ' + mvp.eval : '') + '. Results, key numbers and team of the matchday.', body: b.join('\n')};
  }
  return out;
}

// ---- Graphiques ----
const LBL = {
  kpi: {fr: 'La journée en chiffres', ar: 'الجولة بالأرقام', en: 'The matchday in numbers'},
  margins: {fr: 'Les écarts', ar: 'الفوارق', en: 'Winning margins'},
  five: {fr: 'Le cinq de la journée', ar: 'التشكيلة المثالية', en: 'Team of the matchday'},
  ppg: {fr: 'points par match', ar: 'نقطة في المباراة', en: 'points per game'},
  margin: {fr: 'écart moyen', ar: 'معدّل الفارق', en: 'average margin'},
  home: {fr: 'victoires à domicile', ar: 'انتصارات على الميدان', en: 'home wins'},
  fg3: {fr: 'à 3 points', ar: 'في الثلاثيات', en: 'from three'},
  eval: {fr: 'éval.', ar: 'تقييم', en: 'eff.'},
};
const T = (o, l) => o[l] ?? o.fr;

function tiles(r, l) {
  const xs = [[n1(r.ppg, l), LBL.ppg], [n1(r.margin, l), LBL.margin], [r.homeWins + '/' + r.games.length, LBL.home], fin(r.fg3) ? [n1(r.fg3, l) + ' %', LBL.fg3] : null].filter(Boolean);
  return '<div class="rs-tiles">' + xs.map(([v, k]) => '<div class="rs-tile"><b dir="ltr">' + esc(v) + '</b><span dir="auto">' + esc(T(k, l)) + '</span></div>').join('') + '</div>';
}
// Barres horizontales : un match par ligne, longueur = écart, couleur du vainqueur.
function marginsChart(r, color) {
  const max = Math.max(...r.games.map(f => f.margin), 1);
  return '<div class="rs-margins">' + [...r.games].sort((a, b) => b.margin - a.margin).map(f =>
    '<div class="rs-m"><span class="rs-g"><b>' + esc(f.winner) + '</b> ' + f.ws + '-' + f.ls + ' ' + esc(f.loser) + '</span><span class="rs-track"><i style="width:' + (100 * f.margin / max) + '%;background:' + color(f.winner) + '"></i></span><b class="rs-v">+' + f.margin + '</b></div>').join('') + '</div>';
}
function fiveChart(r, color, l) {
  if (!r.five.length) return '';
  const max = Math.max(...r.five.map(p => p.eval), 1);
  return '<div class="rs-five">' + r.five.map((p, i) => '<div class="rs-p"><span class="rs-rank">' + (i + 1) + '</span><span class="rs-name"><span data-no-tr>' + esc(p.name) + '</span> <small>' + esc(p.team) + '</small></span><span class="rs-track"><i style="width:' + (100 * Math.max(p.eval, 0) / max) + '%;background:' + color(p.team) + '"></i></span><b class="rs-v">' + p.eval + ' <small>' + esc(T(LBL.eval, l)) + '</small></b></div>').join('') + '</div>';
}
export function roundCharts(r, {color, lang = 'fr'} = {}) {
  if (!r) return '';
  const col = color ?? (() => '#0a1530');
  const sec = (k, body) => body ? '<section class="ms-block"><h3 dir="auto">' + esc(T(LBL[k], lang)) + '</h3>' + body + '</section>' : '';
  return '<div class="ms-charts rs-charts" dir="ltr">' + sec('kpi', tiles(r, lang)) + sec('margins', marginsChart(r, col)) + sec('five', fiveChart(r, col, lang)) + '</div>';
}
