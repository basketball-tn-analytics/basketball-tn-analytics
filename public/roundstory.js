// Bilan de journée en article : chiffres clés, meilleures performances, graphiques et texte FR/AR/EN,
// à partir des feuilles de match validées d'une journée (faits de matchstory.js). Fonctions pures, testées
// dans tests/unit.mjs : une valeur absente des feuilles n'apparaît pas (jamais remplacée par zéro).
import {storyline} from './matchstory.js';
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
  // Repères de saison : matchs des journées précédentes (points par match, part des victoires à domicile).
  const before = season.filter(g => fin(g.home_score) && fin(g.away_score) && g.home_score !== g.away_score && (g.round_no ?? 0) < round);
  const seasonPpg = before.length >= 6 ? sum(before.map(g => g.home_score + g.away_score)) / before.length : null;
  const seasonHome = before.length >= 6 ? 100 * before.filter(g => g.home_score > g.away_score).length / before.length : null;
  const leader = standings[0] && standings.filter(r => r.w === standings[0].w && r.l === standings[0].l);
  return {
    round, season: fs[0].season, date: last, games: fs, played: games.filter(g => fin(g.home_score)).length || fs.length,
    points: sum(pts), ppg: sum(pts) / fs.length, margin: sum(fs.map(f => f.margin)) / fs.length,
    homeWins: fs.filter(f => f.homeWon).length, closest, biggest, comebacks,
    fg3: shoot('fg3'), fg2: shoot('fg2'), ft: shoot('ft'),
    bestOffense: best('pts'), best3: best('fg3_pct', 10), bestReb: best('reb'), fewestTov: teams.filter(t => fin(t.tov)).sort((a, b) => a.tov - b.tov)[0] ?? null,
    mvp: top('eval')[0] ?? null, scorer: top('pts')[0] ?? null, rebounder: top('reb')[0] ?? null, passer: top('ast')[0] ?? null,
    five: top('eval', 5), leader: leader?.length ? leader : null, standings, seasonPpg, seasonHome,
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

// Récit court de chaque match : quart décisif (si les quarts sont fiables) et meilleur marqueur de chaque équipe.
const QN = {fr: ['le premier quart', 'le deuxième quart', 'le troisième quart', 'le dernier quart'], ar: ['الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الأخير'], en: ['the first quarter', 'the second quarter', 'the third quarter', 'the fourth quarter']};
const OT = {fr: 'la prolongation', ar: 'الوقت الإضافي', en: 'overtime'};
// Ligne de stats en toutes lettres : points, puis rebonds (≥ 5) et passes (≥ 4) seulement s'ils comptent.
const words = (p, l) => {
  const u = {fr: ['points', 'rebonds', 'passes décisives'], ar: ['نقطة', 'متابعة', 'تمريرة حاسمة'], en: ['points', 'rebounds', 'assists']}[l], x = [p.pts + ' ' + u[0]];
  if (fin(p.reb) && p.reb >= 5) x.push(p.reb + ' ' + u[1]);
  if (fin(p.ast) && p.ast >= 4) x.push(p.ast + ' ' + u[2]);
  return x.length > 1 ? x.slice(0, -1).join(l === 'ar' ? ' و' : ', ') + {fr: ' et ', ar: ' و', en: ' and '}[l] + x.at(-1) : x[0];
};
function gameStory(f, l, i = 0) {
  const s = storyline(f), tw = f.top[f.winner]?.[0], tl = f.top[f.loser]?.[0];
  const where = {fr: f.homeWon ? 'à domicile' : 'à l’extérieur', ar: f.homeWon ? 'على أرضه' : 'خارج أرضه', en: f.homeWon ? 'at home' : 'on the road'}[l];
  const q = s ? (s.best.i < 4 ? QN[l][s.best.i] : OT[l]) : '';
  const out = [];
  if (l === 'fr') {
    out.push([f.winner + ' s’impose ' + where + ' contre ' + f.loser + ', ' + f.ws + '-' + f.ls + '.', f.winner + ' bat ' + f.loser + ' ' + f.ws + '-' + f.ls + ' ' + where + '.', 'Victoire ' + where + ' de ' + f.winner + ' face à ' + f.loser + ', ' + f.ws + '-' + f.ls + '.'][i % 3]);
    if (s?.comeback) out.push('Mené à la pause (' + s.half[0] + '-' + s.half[1] + '), il a renversé la tendance en seconde période.');
    else if (s) out.push('La différence s’est faite dans ' + q + ', remporté ' + s.best.w + '-' + s.best.l + '.');
    if (tw) out.push([tw.name + ' a mené les siens avec ' + words(tw, 'fr') + '.', 'Meilleur marqueur des vainqueurs : ' + tw.name + ', ' + words(tw, 'fr') + '.', tw.name + ' a terminé avec ' + words(tw, 'fr') + '.'][i % 3]);
    if (tl) out.push('Côté ' + f.loser + ', ' + tl.name + ' a inscrit ' + words(tl, 'fr') + '.');
  } else if (l === 'ar') {
    out.push(['فاز ' + f.winner + ' ' + where + ' على ' + f.loser + ' بنتيجة ' + f.ws + '-' + f.ls + '.', 'تغلّب ' + f.winner + ' على ' + f.loser + ' ‏' + f.ws + '-' + f.ls + ' ' + where + '.', 'انتصار ' + f.winner + ' ' + where + ' أمام ' + f.loser + ' بنتيجة ' + f.ws + '-' + f.ls + '.'][i % 3]);
    if (s?.comeback) out.push('كان متأخرًا في الاستراحة (' + s.half[0] + '-' + s.half[1] + ') ثم قلب النتيجة في الشوط الثاني.');
    else if (s) out.push('صُنع الفارق في ' + q + ' الذي انتهى ' + s.best.w + '-' + s.best.l + '.');
    if (tw) out.push(['قاد ' + tw.name + ' فريقه بـ' + words(tw, 'ar') + '.', 'أفضل مسجّل لدى الفائز: ' + tw.name + '، ' + words(tw, 'ar') + '.', 'أنهى ' + tw.name + ' المباراة بـ' + words(tw, 'ar') + '.'][i % 3]);
    if (tl) out.push('ومن جانب ' + f.loser + '، سجّل ' + tl.name + ' ‏' + words(tl, 'ar') + '.');
  } else {
    out.push([f.winner + ' beat ' + f.loser + ' ' + f.ws + '-' + f.ls + ' ' + where + '.', f.winner + ' won ' + f.ws + '-' + f.ls + ' ' + where + ' against ' + f.loser + '.', 'A ' + f.ws + '-' + f.ls + ' win ' + where + ' for ' + f.winner + ' against ' + f.loser + '.'][i % 3]);
    if (s?.comeback) out.push('Trailing at the break (' + s.half[0] + '-' + s.half[1] + '), they turned it around in the second half.');
    else if (s) out.push('The difference came in ' + q + ', won ' + s.best.w + '-' + s.best.l + '.');
    if (tw) out.push([tw.name + ' led the way with ' + words(tw, 'en') + '.', 'Top scorer for the winners: ' + tw.name + ', ' + words(tw, 'en') + '.', tw.name + ' finished with ' + words(tw, 'en') + '.'][i % 3]);
    if (tl) out.push('For ' + f.loser + ', ' + tl.name + ' scored ' + words(tl, 'en') + '.');
  }
  return out.join(' ');
}
// Haut du classement après la journée : les six places qualificatives pour les play-offs.
const TOP = 6;
const topTable = (r, l) => r.standings.slice(0, TOP).map((x, i) => (i + 1) + '. **' + x.code + '** ' + x.w + '-' + x.l + ' (' + (x.diff > 0 ? '+' : '') + x.diff + ')');
const cmp = (v, ref, l) => {
  if (!fin(v) || !fin(ref)) return '';
  const d = r1(v - ref);
  if (Math.abs(d) < 1) return {fr: ', dans la moyenne de la saison', ar: '، في حدود معدّل الموسم', en: ', in line with the season average'}[l];
  const up = d > 0, a = n1(Math.abs(d), l);
  return {fr: ', soit ' + a + ' de ' + (up ? 'plus' : 'moins') + ' que la moyenne de la saison (' + n1(ref, l) + ')', ar: '، أي ' + (up ? 'أكثر' : 'أقل') + ' بـ' + a + ' من معدّل الموسم (' + n1(ref, l) + ')', en: ', ' + a + ' ' + (up ? 'above' : 'below') + ' the season average (' + n1(ref, l) + ')'}[l];
};

// Article du bilan en trois langues (Markdown simple rendu par news.js).
export function writeRoundAnalysis(r) {
  const out = {}, n = r.games.length, mvp = r.mvp, lead = r.leader;
  const leadTxt = l => lead ? lead.map(x => x.code).join(l === 'ar' ? ' و' : l === 'en' ? ' and ' : ' et ') : '';
  // Français
  {
    const head = roundHeadline(r).fr;
    const intro = 'La ' + r.round + (r.round == 1 ? 're' : 'e') + ' journée a livré ' + n + ' matchs' + (r.homeWins === n ? ', tous remportés par l’équipe qui recevait' : r.homeWins === 0 ? ', tous remportés à l’extérieur' : ', avec ' + r.homeWins + ' victoire' + (r.homeWins > 1 ? 's' : '') + ' à domicile') + '. ' + (r.closest.margin <= 5 ? 'Le duel le plus disputé, ' + sc(r.closest) + ', s’est joué à ' + r.closest.margin + ' point' + (r.closest.margin > 1 ? 's' : '') + '.' : 'Aucun match ne s’est joué à moins de six points.') + (lead ? ' ' + (lead.length > 1 ? leadTxt('fr') + ' partagent la tête' : leadTxt('fr') + ' occupe la tête') + ' à l’issue de la journée.' : '');
    const b = [intro, '', '## Les résultats', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (match serré)' : '')), ''];
    b.push('## Match par match', '');
    r.games.forEach((f, i) => b.push('**' + f.home + ' – ' + f.away + '.** ' + gameStory(f, 'fr', i), ''));
    b.push('## Les chiffres clés', '');
    b.push('- **' + n1(r.ppg, 'fr') + ' points** par match en moyenne (' + r.points + ' au total sur ' + n + ' matchs)' + cmp(r.ppg, r.seasonPpg, 'fr') + '.');
    b.push('- Écart moyen : **' + n1(r.margin, 'fr') + ' points**. Victoires à domicile : **' + r.homeWins + ' sur ' + n + '**' + (fin(r.seasonHome) ? ' (' + n1(r.seasonHome, 'fr') + ' % sur la saison)' : '') + '.');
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
      if (r.rebounder && fin(r.rebounder.reb)) b.push('Meilleur rebondeur : **' + r.rebounder.name + '** (' + r.rebounder.team + ', ' + r.rebounder.reb + ' rebonds).', '');
      if (r.passer && fin(r.passer.ast) && r.passer.ast > 0) b.push('Meilleur passeur : **' + r.passer.name + '** (' + r.passer.team + ', ' + r.passer.ast + ' passes décisives).', '');
      b.push('Le cinq de la journée (évaluation FIBA) :', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + ') : ' + p.eval + ' d’éval., ' + line(p, 'fr')));
    }
    if (lead) b.push('', '## Au classement', '', (lead.length > 1 ? leadTxt('fr') + ' partagent la tête' : leadTxt('fr') + ' est en tête') + ' avec ' + lead[0].w + ' victoire' + (lead[0].w > 1 ? 's' : '') + ' et ' + lead[0].l + ' défaite' + (lead[0].l > 1 ? 's' : '') + ' après cette journée.');
    if (r.standings.length > TOP) b.push('', 'Les six premiers, qualifiés pour les play-offs à ce stade (victoires-défaites, différence de points) :', '', ...topTable(r, 'fr'));
    if (r.played > n) b.push('', '*Bilan provisoire : ' + n + ' matchs analysés sur ' + r.played + ' joués dans la journée. Il se complète automatiquement après chaque match.*');
    out.fr = {title: titled(r, 'fr', head), summary: n + ' matchs, ' + n1(r.ppg, 'fr') + ' points par match' + (mvp ? ', ' + mvp.name + ' (' + mvp.team + ') meilleure évaluation avec ' + mvp.eval : '') + '. Résultats, chiffres clés et cinq de la journée.', body: b.join('\n')};
  }
  // Arabe
  {
    const head = roundHeadline(r).ar;
    const intro = 'شهدت الجولة ' + r.round + ' إجراء ' + n + ' مباريات' + (r.homeWins === n ? '، فاز فيها جميعًا أصحاب الأرض' : r.homeWins === 0 ? '، فاز فيها جميعًا الضيوف' : '، منها ' + r.homeWins + ' انتصارات على الميدان') + '. ' + (r.closest.margin <= 5 ? 'وكانت أكثر المواجهات تنافسًا ' + sc(r.closest) + ' بفارق ' + r.closest.margin + ' نقطة.' : 'ولم تُحسم أي مباراة بأقل من ست نقاط.') + (lead ? ' ' + (lead.length > 1 ? 'ويتقاسم ' + leadTxt('ar') + ' الصدارة' : 'ويتصدّر ' + leadTxt('ar') + ' الترتيب') + ' بعد هذه الجولة.' : '');
    const b = [intro, '', '## النتائج', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (مباراة متقاربة)' : '')), ''];
    b.push('## مباراة بمباراة', '');
    r.games.forEach((f, i) => b.push('**' + f.home + ' – ' + f.away + '.** ' + gameStory(f, 'ar', i), ''));
    b.push('## أرقام الجولة', '');
    b.push('- **' + n1(r.ppg, 'ar') + ' نقطة** في المباراة كمعدّل (' + r.points + ' نقطة في ' + n + ' مباريات)' + cmp(r.ppg, r.seasonPpg, 'ar') + '.');
    b.push('- معدّل الفارق: **' + n1(r.margin, 'ar') + ' نقطة**. انتصارات على الميدان: **' + r.homeWins + ' من ' + n + '**' + (fin(r.seasonHome) ? ' (' + n1(r.seasonHome, 'ar') + ' % على مدار الموسم)' : '') + '.');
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
      if (r.rebounder && fin(r.rebounder.reb)) b.push('أفضل متابع: **' + r.rebounder.name + '** (' + r.rebounder.team + '، ' + r.rebounder.reb + ' متابعة).', '');
      if (r.passer && fin(r.passer.ast) && r.passer.ast > 0) b.push('أفضل ممرّر: **' + r.passer.name + '** (' + r.passer.team + '، ' + r.passer.ast + ' تمريرة حاسمة).', '');
      b.push('التشكيلة المثالية للجولة (تقييم FIBA):', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + '): تقييم ' + p.eval + '، ' + line(p, 'ar')));
    }
    if (lead) b.push('', '## في الترتيب', '', (lead.length > 1 ? 'يتقاسم ' + leadTxt('ar') + ' الصدارة' : 'يتصدّر ' + leadTxt('ar') + ' الترتيب') + ' بـ' + lead[0].w + ' انتصارات و' + lead[0].l + ' هزائم بعد هذه الجولة.');
    if (r.standings.length > TOP) b.push('', 'الفرق الستة الأولى، المؤهّلة إلى مرحلة التتويج حاليًا (انتصارات-هزائم، فارق النقاط):', '', ...topTable(r, 'ar'));
    if (r.played > n) b.push('', '*حصيلة مؤقتة: ' + n + ' مباريات محلَّلة من أصل ' + r.played + ' مباريات في الجولة. تُستكمل آليًا بعد كل مباراة.*');
    out.ar = {title: titled(r, 'ar', head), summary: n + ' مباريات، ' + n1(r.ppg, 'ar') + ' نقطة في المباراة' + (mvp ? '، وصاحب أفضل تقييم هو ' + mvp.name + ' (' + mvp.team + ') بـ' + mvp.eval : '') + '. النتائج والأرقام والتشكيلة المثالية.', body: b.join('\n')};
  }
  // Anglais
  {
    const head = roundHeadline(r).en;
    const intro = 'Matchday ' + r.round + ' brought ' + n + ' games' + (r.homeWins === n ? ', all won by the home side' : r.homeWins === 0 ? ', all won on the road' : ', with ' + r.homeWins + ' home win' + (r.homeWins > 1 ? 's' : '')) + '. ' + (r.closest.margin <= 5 ? 'The tightest contest, ' + sc(r.closest) + ', came down to ' + r.closest.margin + ' point' + (r.closest.margin > 1 ? 's' : '') + '.' : 'No game was decided by fewer than six points.') + (lead ? ' ' + leadTxt('en') + (lead.length > 1 ? ' share the lead' : ' lead the table') + ' after the matchday.' : '');
    const b = [intro, '', '## Results', '', ...r.games.map(f => '- **' + sc(f) + '**' + (f.margin <= 5 ? ' (close game)' : '')), ''];
    b.push('## Game by game', '');
    r.games.forEach((f, i) => b.push('**' + f.home + ' v ' + f.away + '.** ' + gameStory(f, 'en', i), ''));
    b.push('## Key numbers', '');
    b.push('- **' + n1(r.ppg, 'en') + ' points** per game on average (' + r.points + ' in ' + n + ' games)' + cmp(r.ppg, r.seasonPpg, 'en') + '.');
    b.push('- Average margin: **' + n1(r.margin, 'en') + ' points**. Home wins: **' + r.homeWins + ' of ' + n + '**' + (fin(r.seasonHome) ? ' (' + n1(r.seasonHome, 'en') + '% over the season)' : '') + '.');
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
      if (r.rebounder && fin(r.rebounder.reb)) b.push('Top rebounder: **' + r.rebounder.name + '** (' + r.rebounder.team + ', ' + r.rebounder.reb + ' rebounds).', '');
      if (r.passer && fin(r.passer.ast) && r.passer.ast > 0) b.push('Top passer: **' + r.passer.name + '** (' + r.passer.team + ', ' + r.passer.ast + ' assists).', '');
      b.push('Team of the matchday (FIBA efficiency):', '', ...r.five.map((p, i) => (i + 1) + '. ' + p.name + ' (' + p.team + '): ' + p.eval + ' eff., ' + line(p, 'en')));
    }
    if (lead) b.push('', '## Standings', '', leadTxt('en') + (lead.length > 1 ? ' share the lead' : ' lead the table') + ' at ' + lead[0].w + '-' + lead[0].l + ' after this matchday.');
    if (r.standings.length > TOP) b.push('', 'The top six, in the play-off spots for now (wins-losses, point difference):', '', ...topTable(r, 'en'));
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
