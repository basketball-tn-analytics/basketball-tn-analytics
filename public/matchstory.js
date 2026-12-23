// Analyses de matchs en articles : chiffres clés, graphiques SVG et texte FR/AR/EN tirés de la feuille de match validée.
// Fonctions pures (testées dans tests/unit.mjs) : aucune donnée inventée ; une valeur absente de la feuille
// n'apparaît ni dans le texte ni dans les graphiques (jamais remplacée par zéro).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fin = x => Number.isFinite(x);
const add = (...xs) => xs.every(fin) ? xs.reduce((s, x) => s + x, 0) : null;
const pct = (m, a) => fin(m) && fin(a) && a > 0 ? 100 * m / a : null;
const r0 = x => Math.round(x);

// Chiffres d'une équipe sur un match (ligne team_stats).
function teamLine(t) {
  if (!t) return null;
  const fgm = add(t.fg2_made, t.fg3_made), fga = add(t.fg2_attempted, t.fg3_attempted);
  return {
    code: t.team_code, pts: t.points, fgm, fga, fg_pct: pct(fgm, fga),
    fg2: t.fg2_made, fg2a: t.fg2_attempted, fg2_pct: pct(t.fg2_made, t.fg2_attempted),
    fg3: t.fg3_made, fg3a: t.fg3_attempted, fg3_pct: pct(t.fg3_made, t.fg3_attempted),
    ft: t.ft_made, fta: t.ft_attempted, ft_pct: pct(t.ft_made, t.ft_attempted),
    oreb: t.off_rebounds, dreb: t.def_rebounds, reb: add(t.off_rebounds, t.def_rebounds),
    ast: t.assists, stl: t.steals, tov: t.turnovers, blk: t.blocks,
  };
}

// Faits d'un match : équipes, quarts, meilleurs joueurs. null si la feuille n'est pas exploitable.
export function matchFacts(g, teamStats, playerStats, links = []) {
  if (!g || !fin(g.home_score) || !fin(g.away_score) || g.home_score === g.away_score) return null;
  const ts = teamStats.filter(r => r.match_id === g.id);
  const home = teamLine(ts.find(r => r.team_code === g.home_team)), away = teamLine(ts.find(r => r.team_code === g.away_team));
  const names = new Map(links.map(l => [l.player_id, l.canonical_name]));
  const players = g.verified ? playerStats.filter(r => r.match_id === g.id && r.played !== false && fin(r.points)).map(r => ({
    name: names.get(r.player_id) ?? r.source_name ?? '', team: r.team_code, pts: r.points,
    reb: add(r.off_rebounds, r.def_rebounds), ast: r.assists, stl: r.steals, blk: r.blocks, eval: fin(r.efficiency) ? r.efficiency : null,
    fgm: add(r.fg2_made, r.fg3_made), fga: add(r.fg2_attempted, r.fg3_attempted), fg3: r.fg3_made, fg3a: r.fg3_attempted, ft: r.ft_made, fta: r.ft_attempted,
    min: fin(r.seconds_played) ? r.seconds_played / 60 : null,
  })).filter(p => p.name) : [];
  // Quarts : seulement si leurs sommes égalent le score final.
  let quarters = null;
  if (Array.isArray(g.periods) && g.periods.length >= 4 && g.periods.every(p => Array.isArray(p) && fin(p[0]) && fin(p[1]))) {
    const h = g.periods.reduce((s, p) => s + p[0], 0), a = g.periods.reduce((s, p) => s + p[1], 0);
    if (h === g.home_score && a === g.away_score) quarters = g.periods.map(([x, y]) => [x, y]);
  }
  const homeWon = g.home_score > g.away_score;
  const byTeam = c => players.filter(p => p.team === c).sort((a, b) => b.pts - a.pts || (b.eval ?? -99) - (a.eval ?? -99));
  return {
    id: g.id, round: g.round_no, date: g.played_on, season: g.season_code,
    home: g.home_team, away: g.away_team, hs: g.home_score, as: g.away_score,
    winner: homeWon ? g.home_team : g.away_team, loser: homeWon ? g.away_team : g.home_team,
    ws: Math.max(g.home_score, g.away_score), ls: Math.min(g.home_score, g.away_score), homeWon,
    margin: Math.abs(g.home_score - g.away_score), quarters,
    teams: {[g.home_team]: home, [g.away_team]: away}, players,
    top: {[g.home_team]: byTeam(g.home_team), [g.away_team]: byTeam(g.away_team)},
  };
}

// Moments du match (point de vue du vainqueur) : quart décisif, mi-temps, retournement.
export function storyline(f) {
  if (!f.quarters) return null;
  const w = f.homeWon ? 0 : 1, l = 1 - w;
  const qs = f.quarters.map((q, i) => ({i, w: q[w], l: q[l], d: q[w] - q[l]}));
  const best = qs.reduce((a, b) => b.d > a.d ? b : a);
  const half = [qs.slice(0, 2).reduce((s, q) => s + q.w, 0), qs.slice(0, 2).reduce((s, q) => s + q.l, 0)];
  let run = 0, cum = [];
  for (const q of qs) { run += q.d; cum.push(run); }
  const maxLead = Math.max(0, ...cum), minLead = Math.min(0, ...cum);
  return {qs, best, half, cum, maxLead, trailedBy: -minLead, comeback: half[0] < half[1], overtime: qs.length > 4};
}

// Clé statistique : l'écart le plus net en faveur du vainqueur (rebonds, pertes, adresse, lancers, passes, interceptions).
export function keyFactor(f) {
  const W = f.teams[f.winner], L = f.teams[f.loser];
  if (!W || !L) return null;
  const c = [];
  if (fin(W.reb) && fin(L.reb)) c.push({k: 'reb', w: W.reb, l: L.reb, s: (W.reb - L.reb) / 5});
  if (fin(W.oreb) && fin(L.oreb)) c.push({k: 'oreb', w: W.oreb, l: L.oreb, s: (W.oreb - L.oreb) / 4});
  if (fin(W.tov) && fin(L.tov)) c.push({k: 'tov', w: W.tov, l: L.tov, s: (L.tov - W.tov) / 4});
  if (fin(W.fg3_pct) && fin(L.fg3_pct) && W.fg3a >= 8 && L.fg3a >= 8) c.push({k: 'fg3', w: W.fg3_pct, l: L.fg3_pct, wm: W.fg3, wa: W.fg3a, lm: L.fg3, la: L.fg3a, s: (W.fg3_pct - L.fg3_pct) / 8});
  if (fin(W.fg2_pct) && fin(L.fg2_pct)) c.push({k: 'fg2', w: W.fg2_pct, l: L.fg2_pct, wm: W.fg2, wa: W.fg2a, lm: L.fg2, la: L.fg2a, s: (W.fg2_pct - L.fg2_pct) / 7});
  if (fin(W.ft_pct) && fin(L.ft_pct) && W.fta >= 6 && L.fta >= 6) c.push({k: 'ft', w: W.ft_pct, l: L.ft_pct, wm: W.ft, wa: W.fta, lm: L.ft, la: L.fta, s: (W.ft_pct - L.ft_pct) / 10});
  if (fin(W.ast) && fin(L.ast)) c.push({k: 'ast', w: W.ast, l: L.ast, s: (W.ast - L.ast) / 5});
  if (fin(W.stl) && fin(L.stl)) c.push({k: 'stl', w: W.stl, l: L.stl, s: (W.stl - L.stl) / 4});
  const best = c.filter(x => x.s > 0).sort((a, b) => b.s - a.s)[0];
  // Paradoxe utile : le perdant a dominé un secteur (ex. rebonds offensifs) sans en profiter.
  const against = c.filter(x => x.s < -0.9).sort((a, b) => a.s - b.s)[0] ?? null;
  return best ? {...best, against} : null;
}

const QF = ['le premier quart-temps', 'le deuxième quart-temps', 'le troisième quart-temps', 'le dernier quart-temps'];
const QA = ['الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الرابع'];
const QE = ['the first quarter', 'the second quarter', 'the third quarter', 'the fourth quarter'];
const qName = (i, l) => i < 4 ? (l === 'ar' ? QA : l === 'en' ? QE : QF)[i] : ({fr: 'la prolongation', ar: 'الوقت الإضافي', en: 'overtime'})[l] + (i > 4 ? ' ' + (i - 3) : '');
const n0 = x => String(r0(x));
const line = (p, l) => {
  const parts = [];
  const u = {fr: ['points', 'rebonds', 'passes'], ar: ['نقطة', 'متابعة', 'تمريرة حاسمة'], en: ['points', 'rebounds', 'assists']}[l];
  parts.push(p.pts + ' ' + u[0]);
  if (fin(p.reb) && p.reb >= 5) parts.push(p.reb + ' ' + u[1]);
  if (fin(p.ast) && p.ast >= 4) parts.push(p.ast + ' ' + u[2]);
  return parts.join(l === 'ar' ? ' و' : ', ');
};
const dd = p => [p.pts, p.reb, p.ast, p.stl, p.blk].filter(x => fin(x) && x >= 10).length >= 2;

// Variété éditoriale : chaque match reçoit un angle et des tournures choisis de façon stable (hachage de son id),
// pour que deux analyses de la même journée ne se ressemblent pas et qu'un article ne change pas à chaque visite.
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pickV = (f, salt, xs) => xs[hash(f.id + ':' + salt) % xs.length];
const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => v[k]);
// Angle du titre : prolongation et retournement d'abord ; sinon au choix entre l'écart, le meilleur marqueur (≥ 25 pts)
// et la clé statistique quand elle est nette.
export function storyAngle(f, s = storyline(f), k = keyFactor(f)) {
  if (s?.overtime) return 'ot';
  if (s?.comeback) return 'comeback';
  const tw = f.top[f.winner]?.[0], c = ['margin'];
  if (tw && tw.pts >= 25) c.push('star', 'star');
  if (k && k.s >= 1.5) c.push('key');
  return pickV(f, 'angle', c);
}
const TITLES = {
  fr: {
    ot: ['{W} s’impose en prolongation face à {L}', 'Au bout de la prolongation, {W} l’emporte contre {L}', '{W} fait la décision en prolongation contre {L}'],
    comeback: ['{W} renverse {L}', 'Mené à la pause, {W} retourne le match contre {L}', 'Le retour gagnant de {W} face à {L}'],
    star: ['{P} porte {W} face à {L}', '{P} et ses {pts} points guident {W} contre {L}', 'Soirée à {pts} points pour {P}, {W} bat {L}'],
    close: ['{W} arrache la victoire face à {L}', '{W} s’en sort de justesse contre {L}', 'Victoire à l’arraché de {W} contre {L}'],
    big: ['{W} s’impose largement face à {L}', 'Large victoire de {W} contre {L}', '{W} maîtrise son match contre {L}'],
    mid: ['{W} prend le dessus sur {L}', '{W} s’impose face à {L}', '{W} dispose de {L}', '{W} bat {L} avec autorité'],
    reb: ['{W} domine {L} au rebond', 'Maître des rebonds, {W} s’offre {L}'],
    oreb: ['Les secondes chances font gagner {W} contre {L}', 'Grâce au rebond offensif, {W} bat {L}'],
    tov: ['{W} profite des pertes de balle pour battre {L}', 'Plus propre ballon en main, {W} bat {L}'],
    fg3: ['{W} fait mouche à trois points contre {L}', 'Adroit de loin, {W} bat {L}'],
    fg2: ['{W} s’impose dans la raquette face à {L}', 'Efficace près du cercle, {W} bat {L}'],
    ft: ['{W} fait la différence sur la ligne contre {L}', 'Les lancers francs donnent la victoire à {W} face à {L}'],
    ast: ['Le collectif de {W} vient à bout de {L}', 'Le ballon circule, {W} bat {L}'],
    stl: ['La défense de {W} fait la différence contre {L}', 'Grâce à ses interceptions, {W} bat {L}'],
  },
  ar: {
    ot: ['{W} يحسم مواجهة {L} في الوقت الإضافي', 'الوقت الإضافي يبتسم لـ{W} أمام {L}', '{W} يفوز على {L} بعد التمديد'],
    comeback: ['{W} يقلب الطاولة على {L}', 'متأخرًا في الاستراحة، {W} يعود ويهزم {L}', 'عودة رائعة لـ{W} أمام {L}'],
    star: ['{P} يقود {W} للفوز على {L}', '{pts} نقطة لـ{P} و{W} يتجاوز {L}', 'سهرة {P} تمنح {W} الفوز على {L}'],
    close: ['{W} ينتزع الفوز أمام {L}', '{W} يفلت بالفوز أمام {L}', 'فوز صعب لـ{W} على {L}'],
    big: ['فوز عريض لـ{W} على {L}', '{W} يفوز بفارق كبير على {L}', '{W} يتحكّم في مباراته أمام {L}'],
    mid: ['{W} يتفوّق على {L}', '{W} يفوز على {L}', '{W} يتجاوز {L}', '{W} يهزم {L} بثبات'],
    reb: ['{W} يسيطر على المتابعات ويهزم {L}', 'سيّد المتابعات، {W} يتفوّق على {L}'],
    oreb: ['الفرص الثانية تمنح {W} الفوز على {L}', 'بفضل المتابعات الهجومية، {W} يفوز على {L}'],
    tov: ['{W} يستغلّ الكرات الضائعة للفوز على {L}', 'أكثر انضباطًا بالكرة، {W} يهزم {L}'],
    fg3: ['الثلاثيات تمنح {W} الفوز على {L}', 'دقيق من بعيد، {W} يهزم {L}'],
    fg2: ['{W} يفرض نفسه تحت السلة أمام {L}', 'فعّال قرب السلة، {W} يهزم {L}'],
    ft: ['الرميات الحرة تحسم مواجهة {W} و{L}', 'من خط الرميات الحرة، {W} يهزم {L}'],
    ast: ['جماعية {W} تتغلّب على {L}', 'الكرة تدور و{W} يهزم {L}'],
    stl: ['دفاع {W} يصنع الفارق أمام {L}', 'بفضل الاعتراضات، {W} يفوز على {L}'],
  },
  en: {
    ot: ['{W} beats {L} in overtime', '{W} outlasts {L} in overtime', 'Overtime goes {W}’s way against {L}'],
    comeback: ['{W} comes back to beat {L}', 'Down at the half, {W} turns it around against {L}', '{W} rallies past {L}'],
    star: ['{P} carries {W} past {L}', '{P} scores {pts} as {W} beats {L}', '{pts}-point night for {P}, {W} tops {L}'],
    close: ['{W} edges {L}', '{W} holds off {L}', '{W} survives {L}'],
    big: ['{W} wins comfortably against {L}', 'Big win for {W} over {L}', '{W} in control against {L}'],
    mid: ['{W} beats {L}', '{W} gets past {L}', '{W} handles {L}', '{W} takes care of {L}'],
    reb: ['{W} owns the boards against {L}', 'Rebounding edge lifts {W} over {L}'],
    oreb: ['Second chances lift {W} over {L}', '{W} crashes the glass to beat {L}'],
    tov: ['{W} capitalise on turnovers to beat {L}', 'Cleaner with the ball, {W} beats {L}'],
    fg3: ['{W} shoots past {L} from deep', 'Hot from three, {W} beats {L}'],
    fg2: ['{W} wins the paint against {L}', 'Efficient inside, {W} beats {L}'],
    ft: ['{W} wins it at the line against {L}', 'Free throws carry {W} past {L}'],
    ast: ['{W} shares the ball to beat {L}', 'Team play lifts {W} over {L}'],
    stl: ['Defence makes the difference for {W} against {L}', 'Steals power {W} past {L}'],
  },
};
const HEADS = {
  fr: {flow: ['Le fil du match', 'Le film du match', 'Quart par quart'], key: ['La clé statistique', 'Le chiffre qui compte', 'Là où le match s’est joué'], men: ['Les hommes du match', 'Les joueurs à retenir', 'Ils ont marqué la rencontre']},
  ar: {flow: ['مجريات المباراة', 'شريط المباراة', 'ربعًا بعد ربع'], key: ['المفتاح الإحصائي', 'الرقم الفاصل', 'أين حُسمت المباراة'], men: ['رجال المباراة', 'لاعبون بارزون', 'نجوم اللقاء']},
  en: {flow: ['How the game unfolded', 'Game story', 'Quarter by quarter'], key: ['The key stat', 'The number that mattered', 'Where it was won'], men: ['Players of the game', 'Standouts', 'Who made the difference']},
};
const bucketOf = (f, s = storyline(f), k = keyFactor(f)) => { const a = storyAngle(f, s, k); return a === 'margin' ? (f.margin <= 5 ? 'close' : f.margin >= 20 ? 'big' : 'mid') : a === 'key' ? k.k : a; };
// Les matchs d'une même journée qui partagent un angle prennent des tournures différentes (rang dans la journée).
function titleOf(f, l, s, k, score, siblings) {
  const bucket = bucketOf(f, s, k), tw = f.top[f.winner]?.[0], xs = TITLES[l][bucket];
  const same = siblings.filter(x => x.round === f.round && x.season === f.season && bucketOf(x) === bucket).map(x => String(x.id)).sort();
  const rank = same.indexOf(String(f.id));
  const tpl = rank < 0 ? pickV(f, 'title', xs) : xs[(hash(f.season + ':' + f.round + ':' + bucket) + rank) % xs.length];
  return fill(tpl, {W: f.winner, L: f.loser, P: tw?.name ?? '', pts: tw?.pts ?? ''}) + ' (' + score + ')';
}
const head = (f, l, part) => '## ' + pickV(f, 'h-' + part, HEADS[l][part]);

// Article d'analyse en trois langues (Markdown simple rendu par news.js).
// siblings : faits des autres matchs de la journée (facultatif), pour éviter deux titres identiques.
export function writeAnalysis(f, {siblings = []} = {}) {
  const s = storyline(f), k = keyFactor(f), W = f.winner, L = f.loser;
  const tw = f.top[W]?.[0], tl = f.top[L]?.[0];
  const bestEval = f.players.filter(p => fin(p.eval)).sort((a, b) => b.eval - a.eval)[0];
  const doubles = f.players.filter(dd);
  const score = f.homeWon ? f.hs + '-' + f.as : f.as + '-' + f.hs;
  const out = {};
  // Français
  {
    const title = titleOf(f, 'fr', s, k, score, siblings);
    const lead = [];
    const hv = {W, L, h0: s?.half[0], h1: s?.half[1], q: s ? qName(s.best.i, 'fr') : '', qw: s?.best.w, ql: s?.best.l, m: f.margin, where: f.homeWon ? 'à domicile' : 'à l’extérieur'};
    if (s?.comeback) lead.push(fill(pickV(f, 'lead', ['Mené à la pause ({h0}-{h1}), {W} a renversé la rencontre', 'Derrière à la mi-temps ({h0}-{h1}), {W} a trouvé les ressources pour l’emporter']), hv));
    else if (s) lead.push(fill(pickV(f, 'lead', ['{W} a fait la différence dans {q} ({qw}-{ql})', 'Tout s’est joué dans {q}, remporté {qw}-{ql} par {W}', '{W} a creusé l’écart dans {q} ({qw}-{ql})']), hv));
    else lead.push(fill(pickV(f, 'lead', ['{W} s’impose de {m} points {where}', 'Victoire de {m} points pour {W} {where}']), hv));
    const sum = lead[0] + '.' + (tw ? ' ' + fill(pickV(f, 'sum', ['{P} termine avec {X}.', '{P} signe {X}.', 'Côté {W}, {P} a compilé {X}.']), {P: tw.name, X: line(tw, 'fr'), W}) : '');
    const b = [head(f, 'fr', 'flow'), ''];
    if (s) {
      b.push('Score par quart-temps : ' + f.quarters.map((q, i) => (i < 4 ? 'Q' + (i + 1) : 'P' + (i - 3)) + ' ' + (f.homeWon ? q[0] + '-' + q[1] : q[1] + '-' + q[0])).join(', ') + ' (' + W + ' en premier).');
      b.push('');
      b.push(s.comeback ? W + ' était mené de ' + (s.half[1] - s.half[0]) + ' points à la mi-temps (' + s.half[0] + '-' + s.half[1] + ') avant de prendre l’avantage en seconde période.' :
        W + ' menait ' + s.half[0] + '-' + s.half[1] + ' à la pause. Son plus gros avantage en fin de quart-temps : ' + s.maxLead + ' points.' + (s.trailedBy ? ' ' + L + ' a mené jusqu’à ' + s.trailedBy + ' points en fin de quart-temps.' : ''));
      if (s.overtime) b.push('', 'Le match s’est décidé en prolongation.');
    } else b.push('Victoire de ' + f.margin + ' points ' + (f.homeWon ? 'à domicile' : 'à l’extérieur') + '. Le détail par quart-temps n’est pas disponible sur la feuille.');
    if (k) {
      b.push('', head(f, 'fr', 'key'), '');
      const KF = {
        reb: () => W + ' a gagné la bataille du rebond : **' + k.w + ' rebonds contre ' + k.l + '**.',
        oreb: () => W + ' a multiplié les secondes chances : **' + k.w + ' rebonds offensifs contre ' + k.l + '**.',
        tov: () => W + ' a mieux protégé le ballon : **' + k.w + ' balles perdues contre ' + k.l + '**.',
        fg3: () => 'L’adresse à trois points a fait la différence : **' + k.wm + ' sur ' + k.wa + ' (' + n0(k.w) + ' %)** pour ' + W + ', ' + k.lm + ' sur ' + k.la + ' (' + n0(k.l) + ' %) pour ' + L + '.',
        fg2: () => W + ' a été plus efficace près du cercle : **' + k.wm + ' sur ' + k.wa + ' à deux points (' + n0(k.w) + ' %)**, contre ' + k.lm + ' sur ' + k.la + ' (' + n0(k.l) + ' %).',
        ft: () => 'Les lancers francs ont pesé : **' + k.wm + ' sur ' + k.wa + ' (' + n0(k.w) + ' %)** pour ' + W + ', ' + k.lm + ' sur ' + k.la + ' (' + n0(k.l) + ' %) pour ' + L + '.',
        ast: () => W + ' a mieux fait circuler le ballon : **' + k.w + ' passes décisives contre ' + k.l + '**.',
        stl: () => W + ' a été plus agressif en défense : **' + k.w + ' interceptions contre ' + k.l + '**.',
      };
      b.push(KF[k.k]());
      if (k.against) {
        const A = {reb: 'au rebond (' + k.against.l + ' contre ' + k.against.w + ')', oreb: 'au rebond offensif (' + k.against.l + ' contre ' + k.against.w + ')', tov: 'dans la gestion du ballon (' + k.against.l + ' balles perdues contre ' + k.against.w + ')', fg3: 'à trois points (' + n0(k.against.l) + ' % contre ' + n0(k.against.w) + ' %)', fg2: 'à deux points (' + n0(k.against.l) + ' % contre ' + n0(k.against.w) + ' %)', ft: 'aux lancers francs (' + n0(k.against.l) + ' % contre ' + n0(k.against.w) + ' %)', ast: 'à la passe (' + k.against.l + ' contre ' + k.against.w + ')', stl: 'aux interceptions (' + k.against.l + ' contre ' + k.against.w + ')'};
        b.push('', 'À l’inverse, ' + L + ' a dominé ' + A[k.against.k] + ', sans que cela suffise.');
      }
    }
    b.push('', head(f, 'fr', 'men'), '');
    for (const p of [tw, tl].filter(Boolean)) b.push('- **' + p.name + '** (' + p.team + ') : ' + line(p, 'fr') + (fin(p.fgm) && fin(p.fga) ? ', ' + p.fgm + ' sur ' + p.fga + ' aux tirs' : '') + '.');
    if (bestEval && ![tw, tl].includes(bestEval)) b.push('- Meilleure évaluation : **' + bestEval.name + '** (' + bestEval.team + '), ' + bestEval.eval + '.');
    for (const p of doubles.filter(p => ![tw, tl].includes(p)).slice(0, 2)) b.push('- Double-double pour **' + p.name + '** (' + p.team + ') : ' + line(p, 'fr') + '.');
    out.fr = {title, summary: sum, body: b.join('\n')};
  }
  // العربية
  {
    const title = titleOf(f, 'ar', s, k, score, siblings);
    const hv = {W, L, h0: s?.half[0], h1: s?.half[1], q: s ? qName(s.best.i, 'ar') : '', qw: s?.best.w, ql: s?.best.l, m: f.margin, where: f.homeWon ? 'على أرضه' : 'خارج أرضه'};
    const lead = fill(pickV(f, 'lead', s?.comeback ? ['{W} قلب النتيجة بعد تأخّره في الاستراحة ({h0}-{h1})', 'رغم تأخّره في الاستراحة ({h0}-{h1})، وجد {W} الحلول للفوز'] : s ? ['{W} صنع الفارق في {q} ({qw}-{ql})', 'كل شيء حُسم في {q} الذي كسبه {W} بنتيجة {qw}-{ql}', '{W} وسّع الفارق في {q} ({qw}-{ql})'] : ['{W} يفوز بفارق {m} نقطة {where}', 'فوز بفارق {m} نقطة لـ{W} {where}']), hv);
    const sum = lead + '.' + (tw ? ' ' + fill(pickV(f, 'sum', ['أنهى {P} المباراة بـ{X}.', 'وقّع {P} على {X}.', 'من جانب {W}، سجّل {P} ‏{X}.']), {P: tw.name, X: line(tw, 'ar'), W}) : '');
    const b = [head(f, 'ar', 'flow'), ''];
    if (s) {
      b.push('النتيجة حسب الأرباع: ' + f.quarters.map((q, i) => (i < 4 ? 'ر' + (i + 1) : 'إ' + (i - 3)) + ' ' + (f.homeWon ? q[0] + '-' + q[1] : q[1] + '-' + q[0])).join('، ') + ' (' + W + ' أولًا).');
      b.push('');
      b.push(s.comeback ? 'كان ' + W + ' متأخرًا بـ' + (s.half[1] - s.half[0]) + ' نقاط في الاستراحة (' + s.half[0] + '-' + s.half[1] + ') قبل أن يتقدّم في الشوط الثاني.' :
        'تقدّم ' + W + ' ‏' + s.half[0] + '-' + s.half[1] + ' في الاستراحة. أكبر فارق لصالحه في نهاية ربع: ' + s.maxLead + ' نقطة.' + (s.trailedBy ? ' وتقدّم ' + L + ' بفارق وصل إلى ' + s.trailedBy + ' نقاط في نهاية أحد الأرباع.' : ''));
      if (s.overtime) b.push('', 'حُسمت المباراة في الوقت الإضافي.');
    } else b.push('فوز بفارق ' + f.margin + ' نقطة ' + (f.homeWon ? 'على أرضه' : 'خارج أرضه') + '. تفاصيل الأرباع غير متوفرة في الورقة.');
    if (k) {
      b.push('', head(f, 'ar', 'key'), '');
      const KF = {
        reb: () => 'كسب ' + W + ' معركة المتابعات: **' + k.w + ' متابعة مقابل ' + k.l + '**.',
        oreb: () => 'ضاعف ' + W + ' الفرص الثانية: **' + k.w + ' متابعة هجومية مقابل ' + k.l + '**.',
        tov: () => 'حافظ ' + W + ' على الكرة بشكل أفضل: **' + k.w + ' كرة ضائعة مقابل ' + k.l + '**.',
        fg3: () => 'صنعت الثلاثيات الفارق: **' + k.wm + ' من ' + k.wa + ' (' + n0(k.w) + ' %)** لـ' + W + '، مقابل ' + k.lm + ' من ' + k.la + ' (' + n0(k.l) + ' %) لـ' + L + '.',
        fg2: () => 'كان ' + W + ' أكثر فعالية قرب السلة: **' + k.wm + ' من ' + k.wa + ' في الثنائيات (' + n0(k.w) + ' %)** مقابل ' + k.lm + ' من ' + k.la + ' (' + n0(k.l) + ' %).',
        ft: () => 'كان للرميات الحرة وزنها: **' + k.wm + ' من ' + k.wa + ' (' + n0(k.w) + ' %)** لـ' + W + '، مقابل ' + k.lm + ' من ' + k.la + ' (' + n0(k.l) + ' %) لـ' + L + '.',
        ast: () => 'تناقل ' + W + ' الكرة بشكل أفضل: **' + k.w + ' تمريرة حاسمة مقابل ' + k.l + '**.',
        stl: () => 'كان ' + W + ' أكثر شراسة دفاعيًا: **' + k.w + ' اعتراضًا مقابل ' + k.l + '**.',
      };
      b.push(KF[k.k]());
      if (k.against) {
        const A = {reb: 'في المتابعات (' + k.against.l + ' مقابل ' + k.against.w + ')', oreb: 'في المتابعات الهجومية (' + k.against.l + ' مقابل ' + k.against.w + ')', tov: 'في الحفاظ على الكرة (' + k.against.l + ' كرة ضائعة مقابل ' + k.against.w + ')', fg3: 'في الثلاثيات (' + n0(k.against.l) + ' % مقابل ' + n0(k.against.w) + ' %)', fg2: 'في الثنائيات (' + n0(k.against.l) + ' % مقابل ' + n0(k.against.w) + ' %)', ft: 'في الرميات الحرة (' + n0(k.against.l) + ' % مقابل ' + n0(k.against.w) + ' %)', ast: 'في التمريرات الحاسمة (' + k.against.l + ' مقابل ' + k.against.w + ')', stl: 'في الاعتراضات (' + k.against.l + ' مقابل ' + k.against.w + ')'};
        b.push('', 'في المقابل، تفوّق ' + L + ' ' + A[k.against.k] + '، دون أن يكفي ذلك.');
      }
    }
    b.push('', head(f, 'ar', 'men'), '');
    for (const p of [tw, tl].filter(Boolean)) b.push('- **' + p.name + '** ‏(' + p.team + '): ' + line(p, 'ar') + (fin(p.fgm) && fin(p.fga) ? '، ' + p.fgm + ' من ' + p.fga + ' في التسديد' : '') + '.');
    if (bestEval && ![tw, tl].includes(bestEval)) b.push('- أفضل تقييم: **' + bestEval.name + '** ‏(' + bestEval.team + ')، ' + bestEval.eval + '.');
    for (const p of doubles.filter(p => ![tw, tl].includes(p)).slice(0, 2)) b.push('- "دبل-دبل" لـ**' + p.name + '** ‏(' + p.team + '): ' + line(p, 'ar') + '.');
    out.ar = {title, summary: sum, body: b.join('\n')};
  }
  // English
  {
    const title = titleOf(f, 'en', s, k, score, siblings);
    const hv = {W, L, h0: s?.half[0], h1: s?.half[1], q: s ? qName(s.best.i, 'en') : '', qw: s?.best.w, ql: s?.best.l, m: f.margin, where: f.homeWon ? 'at home' : 'on the road'};
    const lead = fill(pickV(f, 'lead', s?.comeback ? ['Trailing at half-time ({h0}-{h1}), {W} turned the game around', 'Behind at the break ({h0}-{h1}), {W} found a way to win'] : s ? ['{W} made the difference in {q} ({qw}-{ql})', 'It was all decided in {q}, won {qw}-{ql} by {W}', '{W} pulled away in {q} ({qw}-{ql})'] : ['{W} wins by {m} points {where}', 'A {m}-point win for {W} {where}']), hv);
    const sum = lead + '.' + (tw ? ' ' + fill(pickV(f, 'sum', ['{P} finished with {X}.', '{P} put up {X}.', 'For {W}, {P} posted {X}.']), {P: tw.name, X: line(tw, 'en'), W}) : '');
    const b = [head(f, 'en', 'flow'), ''];
    if (s) {
      b.push('Score by quarter: ' + f.quarters.map((q, i) => (i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3)) + ' ' + (f.homeWon ? q[0] + '-' + q[1] : q[1] + '-' + q[0])).join(', ') + ' (' + W + ' first).');
      b.push('');
      b.push(s.comeback ? W + ' trailed by ' + (s.half[1] - s.half[0]) + ' at half-time (' + s.half[0] + '-' + s.half[1] + ') before taking control in the second half.' :
        W + ' led ' + s.half[0] + '-' + s.half[1] + ' at the break. Largest lead at the end of a quarter: ' + s.maxLead + ' points.' + (s.trailedBy ? ' ' + L + ' led by as many as ' + s.trailedBy + ' at the end of a quarter.' : ''));
      if (s.overtime) b.push('', 'The game was decided in overtime.');
    } else b.push('A ' + f.margin + '-point win ' + (f.homeWon ? 'at home' : 'on the road') + '. The quarter-by-quarter score is not available on the sheet.');
    if (k) {
      b.push('', head(f, 'en', 'key'), '');
      const KF = {
        reb: () => W + ' won the battle of the boards: **' + k.w + ' rebounds to ' + k.l + '**.',
        oreb: () => W + ' created extra chances: **' + k.w + ' offensive rebounds to ' + k.l + '**.',
        tov: () => W + ' took better care of the ball: **' + k.w + ' turnovers to ' + k.l + '**.',
        fg3: () => 'Three-point shooting made the difference: **' + k.wm + ' of ' + k.wa + ' (' + n0(k.w) + '%)** for ' + W + ', ' + k.lm + ' of ' + k.la + ' (' + n0(k.l) + '%) for ' + L + '.',
        fg2: () => W + ' was more efficient inside: **' + k.wm + ' of ' + k.wa + ' on two-pointers (' + n0(k.w) + '%)**, against ' + k.lm + ' of ' + k.la + ' (' + n0(k.l) + '%).',
        ft: () => 'Free throws weighed in: **' + k.wm + ' of ' + k.wa + ' (' + n0(k.w) + '%)** for ' + W + ', ' + k.lm + ' of ' + k.la + ' (' + n0(k.l) + '%) for ' + L + '.',
        ast: () => W + ' moved the ball better: **' + k.w + ' assists to ' + k.l + '**.',
        stl: () => W + ' was more aggressive on defence: **' + k.w + ' steals to ' + k.l + '**.',
      };
      b.push(KF[k.k]());
      if (k.against) {
        const A = {reb: 'on the boards (' + k.against.l + ' to ' + k.against.w + ')', oreb: 'on the offensive glass (' + k.against.l + ' to ' + k.against.w + ')', tov: 'in ball security (' + k.against.l + ' turnovers to ' + k.against.w + ')', fg3: 'from three (' + n0(k.against.l) + '% to ' + n0(k.against.w) + '%)', fg2: 'inside the arc (' + n0(k.against.l) + '% to ' + n0(k.against.w) + '%)', ft: 'at the line (' + n0(k.against.l) + '% to ' + n0(k.against.w) + '%)', ast: 'in assists (' + k.against.l + ' to ' + k.against.w + ')', stl: 'in steals (' + k.against.l + ' to ' + k.against.w + ')'};
        b.push('', 'On the other hand, ' + L + ' had the edge ' + A[k.against.k] + ', but it was not enough.');
      }
    }
    b.push('', head(f, 'en', 'men'), '');
    for (const p of [tw, tl].filter(Boolean)) b.push('- **' + p.name + '** (' + p.team + '): ' + line(p, 'en') + (fin(p.fgm) && fin(p.fga) ? ', ' + p.fgm + ' of ' + p.fga + ' shooting' : '') + '.');
    if (bestEval && ![tw, tl].includes(bestEval)) b.push('- Best efficiency: **' + bestEval.name + '** (' + bestEval.team + '), ' + bestEval.eval + '.');
    for (const p of doubles.filter(p => ![tw, tl].includes(p)).slice(0, 2)) b.push('- Double-double for **' + p.name + '** (' + p.team + '): ' + line(p, 'en') + '.');
    out.en = {title, summary: sum, body: b.join('\n')};
  }
  return out;
}

// ---- Graphiques (SVG, sens gauche → droite dans toutes les langues) ----
const LBL = {
  flow: {fr: 'Le fil du match', ar: 'مجريات المباراة', en: 'Game flow'},
  flowSub: {fr: 'Points par quart-temps et écart cumulé', ar: 'النقاط في كل ربع والفارق التراكمي', en: 'Points per quarter and running margin'},
  duel: {fr: 'Le duel en chiffres', ar: 'المواجهة بالأرقام', en: 'Head to head'},
  players: {fr: 'Les marqueurs', ar: 'أبرز المسجّلين', en: 'Top scorers'},
  margin: {fr: 'écart', ar: 'الفارق', en: 'margin'},
  noQuarters: {fr: 'Détail par quart-temps indisponible.', ar: 'تفاصيل الأرباع غير متوفرة.', en: 'Quarter-by-quarter score unavailable.'},
  stats: {fg2: {fr: 'Réussite à 2 pts', ar: 'نسبة الثنائيات', en: '2-pt %'}, fg3: {fr: 'Réussite à 3 pts', ar: 'نسبة الثلاثيات', en: '3-pt %'}, ft: {fr: 'Lancers francs', ar: 'الرميات الحرة', en: 'Free throws'}, oreb: {fr: 'Rebonds offensifs', ar: 'متابعات هجومية', en: 'Offensive rebounds'}, dreb: {fr: 'Rebonds défensifs', ar: 'متابعات دفاعية', en: 'Defensive rebounds'}, ast: {fr: 'Passes décisives', ar: 'تمريرات حاسمة', en: 'Assists'}, stl: {fr: 'Interceptions', ar: 'اعتراضات', en: 'Steals'}, tov: {fr: 'Balles perdues', ar: 'كرات ضائعة', en: 'Turnovers'}},
};
const T = (o, l) => o[l] ?? o.fr;
const QL = (i, l) => i < 4 ? (l === 'ar' ? 'ر' : 'Q') + (i + 1) : (l === 'ar' ? 'إ' : l === 'en' ? 'OT' : 'P') + (i - 3);

// 1. Le fil du match : barres des points par quart (deux couleurs) + courbe de l'écart cumulé (domicile − extérieur).
function flowChart(f, color, l) {
  if (!f.quarters) return '<p class="muted">' + esc(T(LBL.noQuarters, l)) + '</p>';
  const q = f.quarters, n = q.length, W = 640, L = 34, R = 14, top = 24, bars = 150, mtop = top + bars + 44, mh = 70, H = mtop + mh + 12;
  const max = Math.max(...q.flat()), slot = (W - L - R) / n, bw = Math.min(28, slot / 3);
  const ch = color(f.home), ca = color(f.away, f.home);
  let s = '';
  for (let i = 0; i <= 2; i++) { const v = Math.round(max * i / 2), y = top + bars * (1 - v / max); s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="#e6e8ec"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="ax">' + v + '</text>'; }
  let cum = 0; const pts = [[L, mtop + mh / 2]];
  const cums = q.map(p => (cum += p[0] - p[1]));
  const mm = Math.max(4, ...cums.map(Math.abs));
  q.forEach(([h, a], i) => {
    const x = L + slot * i + slot / 2, yh = top + bars * (1 - h / max), ya = top + bars * (1 - a / max);
    s += '<g><title>' + esc(QL(i, l) + ' · ' + f.home + ' ' + h + ' – ' + a + ' ' + f.away) + '</title>' +
      '<rect x="' + (x - bw - 2) + '" y="' + yh + '" width="' + bw + '" height="' + (top + bars - yh) + '" rx="3" fill="' + ch + '"/>' +
      '<rect x="' + (x + 2) + '" y="' + ya + '" width="' + bw + '" height="' + (top + bars - ya) + '" rx="3" fill="' + ca + '"/>' +
      '<text x="' + (x - bw / 2 - 2) + '" y="' + (yh - 5) + '" text-anchor="middle" class="val">' + h + '</text>' +
      '<text x="' + (x + bw / 2 + 2) + '" y="' + (ya - 5) + '" text-anchor="middle" class="val">' + a + '</text>' +
      '<text x="' + x + '" y="' + (top + bars + 15) + '" text-anchor="middle" class="ax">' + esc(QL(i, l)) + '</text></g>';
    pts.push([L + slot * (i + 1), mtop + mh / 2 - (mh / 2) * cums[i] / mm]);
  });
  const mid = mtop + mh / 2;
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + mid + '" y2="' + mid + '" stroke="#c9ced6" stroke-dasharray="3 3"/>';
  const area = 'M' + pts.map(p => p.join(',')).join('L') + 'L' + pts.at(-1)[0] + ',' + mid + 'Z';
  s += '<clipPath id="cu-' + esc(f.id) + '"><rect x="0" y="0" width="' + W + '" height="' + mid + '"/></clipPath><clipPath id="cd-' + esc(f.id) + '"><rect x="0" y="' + mid + '" width="' + W + '" height="' + H + '"/></clipPath>';
  s += '<path d="' + area + '" fill="' + ch + '" opacity=".22" clip-path="url(#cu-' + esc(f.id) + ')"/><path d="' + area + '" fill="' + ca + '" opacity=".22" clip-path="url(#cd-' + esc(f.id) + ')"/>';
  s += '<polyline points="' + pts.map(p => p.join(',')).join(' ') + '" fill="none" stroke="#111" stroke-width="2"/>';
  pts.slice(1).forEach((p, i) => { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#111"/><text x="' + p[0] + '" y="' + (p[1] + (cums[i] >= 0 ? -7 : 15)) + '" text-anchor="middle" class="val sm">' + (cums[i] > 0 ? '+' : '') + cums[i] + '</text>'; });
  s += '<text x="' + (L + 2) + '" y="' + (mtop - 8) + '" class="ax">' + esc(T(LBL.margin, l)) + ' (' + esc(f.home) + ' − ' + esc(f.away) + ')</text>';
  const legend = '<p class="ms-legend"><span><i style="background:' + ch + '"></i>' + esc(f.home) + '</span><span><i style="background:' + ca + '"></i>' + esc(f.away) + '</span></p>';
  return legend + '<svg class="ms-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(T(LBL.flowSub, l)) + '">' + s + '</svg>';
}

// 2. Le duel en chiffres : barres opposées, la meilleure valeur en couleur pleine.
function duelChart(f, color, l) {
  const A = f.teams[f.home], B = f.teams[f.away];
  if (!A || !B) return '';
  const rows = [['fg2', 'fg2_pct', '%'], ['fg3', 'fg3_pct', '%'], ['ft', 'ft_pct', '%'], ['oreb', 'oreb'], ['dreb', 'dreb'], ['ast', 'ast'], ['stl', 'stl'], ['tov', 'tov', '', true]]
    .filter(([, k]) => fin(A[k]) && fin(B[k]));
  if (!rows.length) return '';
  const ch = color(f.home), ca = color(f.away, f.home);
  return '<div class="ms-duel" dir="ltr"><div class="ms-duel-head"><b style="color:' + ch + '">' + esc(f.home) + '</b><b style="color:' + ca + '">' + esc(f.away) + '</b></div>' + rows.map(([lab, k, unit, low]) => {
    const a = A[k], b = B[k], m = Math.max(a, b) || 1, aw = a === b ? false : low ? a < b : a > b, bw = a === b ? false : !aw;
    const v = x => unit === '%' ? n0(x) + ' %' : String(x);
    const sub = x => k === 'fg2_pct' ? x.fg2 + '/' + x.fg2a : k === 'fg3_pct' ? x.fg3 + '/' + x.fg3a : k === 'ft_pct' ? x.ft + '/' + x.fta : '';
    return '<div class="ms-row"><span class="ms-v' + (aw ? ' on' : '') + '">' + esc(v(a)) + (sub(A) ? '<small>' + esc(sub(A)) + '</small>' : '') + '</span>' +
      '<span class="ms-bar l"><i style="width:' + (100 * a / m) + '%;background:' + ch + (aw ? '' : ';opacity:.35') + '"></i></span>' +
      '<span class="ms-lab" dir="auto">' + esc(T(LBL.stats[lab], l)) + '</span>' +
      '<span class="ms-bar r"><i style="width:' + (100 * b / m) + '%;background:' + ca + (bw ? '' : ';opacity:.35') + '"></i></span>' +
      '<span class="ms-v' + (bw ? ' on' : '') + '">' + esc(v(b)) + (sub(B) ? '<small>' + esc(sub(B)) + '</small>' : '') + '</span></div>';
  }).join('') + '</div>';
}

// 3. Les marqueurs : trois meilleurs de chaque équipe, barres proportionnelles aux points.
function scorersChart(f, color, l) {
  const sides = [f.home, f.away].map(c => [c, (f.top[c] ?? []).slice(0, 3)]).filter(([, ps]) => ps.length);
  if (!sides.length) return '';
  const max = Math.max(...sides.flatMap(([, ps]) => ps.map(p => p.pts)), 1);
  const u = {fr: ['pts', 'reb', 'pd'], ar: ['ن', 'م', 'ت'], en: ['pts', 'reb', 'ast']}[l] ?? ['pts', 'reb', 'pd'];
  return '<div class="ms-scorers">' + sides.map(([c, ps], si) => '<div><h4 style="color:' + color(c, si ? f.home : undefined) + '">' + esc(c) + '</h4>' + ps.map(p =>
    '<div class="ms-sc"><span class="ms-name" data-no-tr>' + esc(p.name) + '</span><span class="ms-track"><i style="width:' + (100 * p.pts / max) + '%;background:' + color(c, si ? f.home : undefined) + '"></i></span><b dir="ltr">' + p.pts + '</b><small dir="ltr">' + [fin(p.reb) ? p.reb + ' ' + u[1] : '', fin(p.ast) ? p.ast + ' ' + u[2] : ''].filter(Boolean).join(' · ') + '</small></div>').join('') + '</div>').join('') + '</div>';
}

// Bloc complet pour un article : trois graphiques, légendes traduites.
export function matchCharts(f, {color, lang = 'fr'} = {}) {
  if (!f) return '';
  const col = color ?? (() => '#0a1530');
  const sec = (k, body) => body ? '<section class="ms-block"><h3 dir="auto">' + esc(T(LBL[k], lang)) + '</h3>' + body + '</section>' : '';
  return '<div class="ms-charts" dir="ltr">' + sec('flow', flowChart(f, col, lang)) + sec('duel', duelChart(f, col, lang)) + sec('players', scorersChart(f, col, lang)) + '</div>';
}

// Mini-courbe de l'écart pour les cartes (vainqueur au-dessus).
export function sparkline(f, color) {
  if (!f?.quarters) return '';
  const sign = f.homeWon ? 1 : -1;
  let c = 0; const cums = [0, ...f.quarters.map(p => (c += sign * (p[0] - p[1])))];
  const mm = Math.max(4, ...cums.map(Math.abs)), W = 120, H = 34, X = i => 2 + (W - 4) * i / (cums.length - 1), Y = v => H / 2 - (H / 2 - 3) * v / mm;
  const d = cums.map((v, i) => X(i) + ',' + Y(v)).join(' ');
  return '<svg class="ms-spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><line x1="0" x2="' + W + '" y1="' + H / 2 + '" y2="' + H / 2 + '" stroke="#c9ced6" stroke-dasharray="2 2"/><polyline points="' + d + '" fill="none" stroke="' + color(f.winner) + '" stroke-width="2.5" stroke-linejoin="round"/><circle cx="' + X(cums.length - 1) + '" cy="' + Y(cums.at(-1)) + '" r="3" fill="' + color(f.winner) + '"/></svg>';
}
