// Récits et records construits à partir des feuilles de match (aucune donnée inventée).
// recap() : résumé du match en quelques phrases ; preview() : avant-match ; records() : meilleures performances.
// Tous les textes passent par L({fr, ar, en}) : chaque phrase existe dans les trois langues.
import {L} from './i18n.js';
import {periodSummary} from './matchsheet.js';

const n = v => Number.isFinite(v) ? v : 0;
const reb = r => (Number.isFinite(r.off_rebounds) || Number.isFinite(r.def_rebounds)) ? n(r.off_rebounds) + n(r.def_rebounds) : null;
const fga = r => n(r.fg2_attempted) + n(r.fg3_attempted);
const efg = r => fga(r) ? 100 * (n(r.fg2_made) + 1.5 * n(r.fg3_made)) / fga(r) : null;
const pct = v => Math.round(v) + ' %';
const ord = (k, l) => l === 'en' ? k + ([, 'st', 'nd', 'rd'][k] ?? 'th') : l === 'ar' ? String(k) : k + (k === 1 ? 'er' : 'e');

// Facteur clé : l'écart le plus net en faveur du vainqueur parmi les Four Factors.
function keyFactor(w, l) {
  const cands = [];
  const ew = efg(w), el = efg(l);
  if (ew != null && el != null) cands.push({gap: (ew - el) / 4, fr: `l’adresse (eFG% ${pct(ew)} contre ${pct(el)})`, ar: `الدقة في التسديد (eFG% ${pct(ew)} مقابل ${pct(el)})`, en: `shooting (eFG% ${pct(ew)} vs ${pct(el)})`});
  if (Number.isFinite(w.turnovers) && Number.isFinite(l.turnovers)) cands.push({gap: (l.turnovers - w.turnovers) / 3, fr: `moins de balles perdues (${w.turnovers} contre ${l.turnovers})`, ar: `كرات ضائعة أقل (${w.turnovers} مقابل ${l.turnovers})`, en: `fewer turnovers (${w.turnovers} vs ${l.turnovers})`});
  if (Number.isFinite(w.off_rebounds) && Number.isFinite(l.off_rebounds)) cands.push({gap: (w.off_rebounds - l.off_rebounds) / 3, fr: `le rebond offensif (${w.off_rebounds} contre ${l.off_rebounds})`, ar: `المتابعة الهجومية (${w.off_rebounds} مقابل ${l.off_rebounds})`, en: `offensive rebounding (${w.off_rebounds} vs ${l.off_rebounds})`});
  if (Number.isFinite(w.ft_made) && Number.isFinite(l.ft_made)) cands.push({gap: (w.ft_made - l.ft_made) / 4, fr: `les lancers francs (${w.ft_made} réussis contre ${l.ft_made})`, ar: `الرميات الحرة (${w.ft_made} ناجحة مقابل ${l.ft_made})`, en: `free throws (${w.ft_made} made vs ${l.ft_made})`});
  if (Number.isFinite(w.fg3_made) && Number.isFinite(l.fg3_made)) cands.push({gap: (w.fg3_made - l.fg3_made) / 3, fr: `le tir à 3 points (${w.fg3_made} paniers contre ${l.fg3_made})`, ar: `التسديد الثلاثي (${w.fg3_made} سلة مقابل ${l.fg3_made})`, en: `three-point shooting (${w.fg3_made} makes vs ${l.fg3_made})`});
  const best = cands.sort((a, b) => b.gap - a.gap)[0];
  return best && best.gap >= 1 ? best : null;
}

// Série en cours du vainqueur, matchs triés par journée jusqu'à celui-ci inclus.
function streak(team, history) {
  let k = 0;
  for (const g of history.slice().reverse()) {
    if (g.home_team !== team && g.away_team !== team) continue;
    const win = (g.home_team === team ? g.home_score - g.away_score : g.away_score - g.home_score) > 0;
    if (!win) break; k++;
  }
  return k;
}

export function recap(g, {teamRows = [], playerRows = [], history = [], name = r => r.source_name} = {}) {
  if (!Number.isFinite(g.home_score) || !Number.isFinite(g.away_score) || g.home_score === g.away_score) return [];
  const homeWin = g.home_score > g.away_score, W = homeWin ? g.home_team : g.away_team, Lo = homeWin ? g.away_team : g.home_team;
  const ws = Math.max(g.home_score, g.away_score), ls = Math.min(g.home_score, g.away_score), d = ws - ls;
  const out = [];
  const where = homeWin ? L({fr: 'à domicile', ar: 'على أرضه', en: 'at home'}) : L({fr: 'à l’extérieur', ar: 'خارج أرضه', en: 'on the road'});
  out.push(d <= 3 ? L({fr: `${W} s’impose au bout du suspense face à ${Lo} (${ws}–${ls}), ${where}.`, ar: `${W} يفوز في الأنفاس الأخيرة على ${Lo} (${ws}–${ls})، ${where}.`, en: `${W} edge ${Lo} in a thriller (${ws}–${ls}), ${where}.`})
    : d >= 20 ? L({fr: `${W} domine largement ${Lo} (${ws}–${ls}, +${d}), ${where}.`, ar: `${W} يتفوّق بوضوح على ${Lo} (${ws}–${ls}، +${d})، ${where}.`, en: `${W} rout ${Lo} (${ws}–${ls}, +${d}) ${where}.`})
    : L({fr: `${W} bat ${Lo} ${ws}–${ls}, ${where}.`, ar: `${W} يفوز على ${Lo} ${ws}–${ls}، ${where}.`, en: `${W} beat ${Lo} ${ws}–${ls} ${where}.`}));
  // Déroulé : retour après la pause, ou quart-temps décisif.
  const ps = periodSummary(g);
  if (ps?.complete) {
    const q = ps.periods.map(p => homeWin ? [p.home, p.away] : [p.away, p.home]);
    const half = q.slice(0, 2).reduce((s, p) => s + p[0] - p[1], 0);
    if (half < 0) out.push(L({fr: `Mené de ${-half} point${-half > 1 ? 's' : ''} à la pause, ${W} a renversé le match.`, ar: `بعد تأخّره بـ ${-half} نقطة بين الشوطين، قلب ${W} النتيجة.`, en: `Down ${-half} at halftime, ${W} turned the game around.`}));
    else {
      const i = q.map((p, k) => [p[0] - p[1], k]).sort((a, b) => b[0] - a[0])[0];
      if (i && i[0] >= 6) { const [a, b] = q[i[1]], k = i[1] + 1, ot = k > 4; out.push(L({fr: `La différence s’est faite ${ot ? 'en prolongation' : `au ${ord(k, 'fr')} quart-temps`} (${a}–${b}).`, ar: `صُنع الفارق ${ot ? 'في الوقت الإضافي' : `في الربع ${['', 'الأول', 'الثاني', 'الثالث', 'الرابع'][k]}`} (${a}–${b}).`, en: `The game swung ${ot ? 'in overtime' : `in the ${ord(k, 'en')} quarter`} (${a}–${b}).`})); }
    }
  }
  const wr = teamRows.find(r => r.team_code === W), lr = teamRows.find(r => r.team_code === Lo);
  const kf = wr && lr ? keyFactor(wr, lr) : null;
  if (kf) out.push(L({fr: `Clé du match : ${kf.fr}.`, ar: `مفتاح المباراة: ${kf.ar}.`, en: `Key to the game: ${kf.en}.`}));
  const best = playerRows.filter(r => Number.isFinite(r.efficiency)).sort((a, b) => b.efficiency - a.efficiency)[0];
  if (best) { const p = n(best.points), rb = n(reb(best)), as = n(best.assists), nm = name(best); out.push(L({fr: `${nm} (${best.team_code}) a pesé le plus : ${p} pts, ${rb} reb, ${as} passes.`, ar: `${nm} (${best.team_code}) كان الأكثر تأثيرًا: ${p} نقطة، ${rb} متابعة، ${as} تمريرات.`, en: `${nm} (${best.team_code}) led the way: ${p} pts, ${rb} reb, ${as} ast.`})); }
  const s = streak(W, history);
  if (s >= 3) out.push(L({fr: `${s}e victoire de suite pour ${W}.`, ar: `الانتصار ${s} على التوالي لـ ${W}.`, en: `${W} have now won ${s} in a row.`}));
  return out;
}

// Avant-match à partir des formes (bilan, 5 derniers, points) et de la dernière confrontation.
export function preview(home, away, a, b) {
  if (!a || !b || !a.n || !b.n) return '';
  const last5 = s => s.games.slice(-5).filter(g => g.pf > g.pa).length;
  const fa = last5(a), fb = last5(b), out = [];
  out.push(L({fr: `${home} (${a.w}-${a.l}) reçoit ${away} (${b.w}-${b.l}).`, ar: `${home} (${a.w}-${a.l}) يستقبل ${away} (${b.w}-${b.l}).`, en: `${home} (${a.w}-${a.l}) host ${away} (${b.w}-${b.l}).`}));
  if (Math.abs(fa - fb) >= 2) { const [t, k] = fa > fb ? [home, fa] : [away, fb]; out.push(L({fr: `${t} arrive en forme : ${k} victoires sur les 5 derniers matchs.`, ar: `${t} في أفضل حال: ${k} انتصارات في آخر 5 مباريات.`, en: `${t} come in hot: ${k} wins in their last 5.`})); }
  const prev = a.games.filter(g => g.opp === away).at(-1);
  if (prev) { const d = prev.pf - prev.pa, t = d > 0 ? home : away; out.push(L({fr: `Dernier duel (${/^P/.test(prev.tag) ? prev.tag : 'J' + prev.round}) : victoire de ${t} de ${Math.abs(d)} point${Math.abs(d) > 1 ? 's' : ''}.`, ar: `آخر مواجهة (${/^P/.test(prev.tag) ? prev.tag : 'ج' + prev.round}): فوز ${t} بفارق ${Math.abs(d)} نقطة.`, en: `Last meeting (${/^P/.test(prev.tag) ? prev.tag : 'R' + prev.round}): ${t} won by ${Math.abs(d)}.`})); }
  return out.join(' ');
}

// Records individuels et collectifs sur un ensemble de feuilles (saison ou club).
export const RECORD_CATS = [
  ['points', {fr: 'Points', ar: 'النقاط', en: 'Points'}, r => r.points],
  ['reb', {fr: 'Rebonds', ar: 'المتابعات', en: 'Rebounds'}, reb],
  ['assists', {fr: 'Passes décisives', ar: 'التمريرات الحاسمة', en: 'Assists'}, r => r.assists],
  ['steals', {fr: 'Interceptions', ar: 'الاعتراضات', en: 'Steals'}, r => r.steals],
  ['blocks', {fr: 'Contres', ar: 'الصدّات', en: 'Blocks'}, r => r.blocks],
  ['fg3', {fr: 'Paniers à 3 points', ar: 'السلات الثلاثية', en: '3-pointers made'}, r => r.fg3_made],
  ['eff', {fr: 'Évaluation', ar: 'التقييم', en: 'Efficiency'}, r => r.efficiency],
];
export function records(playerRows) {
  return RECORD_CATS.map(([key, label, get]) => {
    let best = null;
    for (const r of playerRows) { const v = get(r); if (Number.isFinite(v) && v > 0 && (!best || v > best.v)) best = {v, r}; }
    return best ? {key, label: L(label), ...best} : null;
  }).filter(Boolean);
}
export function teamRecords(matches, team = null) {
  const out = [], push = (key, label, v, g, side) => { if (Number.isFinite(v) && (!out.find(x => x.key === key) || v > out.find(x => x.key === key).v)) { const i = out.findIndex(x => x.key === key); const o = {key, label: L(label), v, g, team: side}; i < 0 ? out.push(o) : out.splice(i, 1, o); } };
  for (const g of matches) {
    if (!Number.isFinite(g.home_score) || !Number.isFinite(g.away_score)) continue;
    for (const [t, pf, pa] of [[g.home_team, g.home_score, g.away_score], [g.away_team, g.away_score, g.home_score]]) {
      if (team && t !== team) continue;
      push('pts', {fr: 'Plus de points marqués', ar: 'أكثر نقاط مسجّلة', en: 'Most points scored'}, pf, g, t);
      if (pf > pa) push('win', {fr: 'Plus large victoire', ar: 'أكبر فوز', en: 'Biggest win'}, pf - pa, g, t);
    }
  }
  return out;
}
