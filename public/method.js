// Page « Méthode » publique : d'où viennent les chiffres, comment ils sont contrôlés, ce que disent les modèles.
// Les chiffres de couverture sont calculés à partir des données chargées, jamais saisis à la main.
import {latestRound, roundTag} from './phases.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const REPO = 'https://github.com/basketball-tn-analytics/basketball-tn-analytics';

// Couverture d'une saison : matchs, box scores validés, dernière journée, identités rapprochées.
export function coverage(data, season) {
  const matches = data.matches.filter(m => m.season_code === season);
  const ids = new Set(matches.map(m => m.id));
  const players = new Set(data.playerStats.filter(r => ids.has(r.match_id) && r.played !== false).map(r => r.player_id));
  const linked = new Set(data.links.map(l => l.player_id));
  const dates = matches.map(m => m.played_on).filter(Boolean).sort();
  return {
    matches: matches.length,
    verified: matches.filter(m => m.verified).length,
    lastRound: latestRound(data.rounds, season, matches),
    lastTag: roundTag(data.rounds, season, latestRound(data.rounds, season, matches)),
    lastDate: dates.at(-1) ?? null,
    players: players.size,
    linked: [...players].filter(p => linked.has(p)).length,
  };
}

// « Signaler une erreur » est mis de côté (décision du propriétaire) : lien masqué tant que ce drapeau est faux.
export const REPORT_LINK = false;
// Lien « signaler une erreur » : ticket GitHub prérempli avec l'écran et l'adresse exacte de la page.
export function reportUrl(screen, href) {
  const body = `**Écran** : ${screen}\n**Adresse** : ${href}\n\n**Ce qui est faux** :\n\n**Valeur correcte et source (feuille de match, photo, lien)** :\n`;
  return `${REPO}/issues/new?` + new URLSearchParams({title: `[Erreur de données] ${screen}`, labels: 'erreur-donnees', body});
}

const frDate = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) : '—';
const section = (title, html) => `<section class="panel method-section"><h3>${esc(title)}</h3>${html}</section>`;

export function methodScreen(data, season, href, lang = 'fr') {
  if (lang === 'ar') return methodScreenAr(data, season);
  if (lang === 'en') return methodScreenEn(data, season);
  const c = coverage(data, season);
  const pct = c.players ? Math.round(100 * c.linked / c.players) : null;
  const kpi = (v, l) => `<div class="method-kpi"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`;
  return `<div class="method">` +
    section('En bref', `<p>Toutes les statistiques viennent des feuilles de match FIBA officielles de la Pro A. Elles sont importées, contrôlées puis publiées ; aucun chiffre n'est estimé à la place d'une donnée manquante.</p>` +
      `<div class="method-kpis">${kpi(c.matches, 'matchs ' + season)}${kpi(c.verified, 'box scores complets validés')}${kpi(c.lastRound ? c.lastTag : '—', 'dernière journée importée')}${kpi(frDate(c.lastDate), 'dernier match')}${kpi(pct == null ? '—' : pct + ' %', 'joueurs rapprochés (' + c.linked + ' / ' + c.players + ')')}</div>`) +
    section('Sources', `<ul><li><strong>Source principale</strong> : les feuilles de match FIBA (box scores) de chaque rencontre, conservées en privé.</li><li><strong>Contrôle croisé</strong> : une source publique de résultats pour les scores, les calendriers et l'orthographe des noms. Un score vu seulement sur une source externe reste provisoire.</li><li>Les feuilles de match ne sont jamais publiées telles quelles ; seules les statistiques en sont extraites.</li></ul>`) +
    section('Contrôles avant publication', `<ul><li>Le score de chaque équipe doit être égal à la somme des points de ses joueurs.</li><li>Une donnée absente reste vide (« — ») : elle n'est jamais remplacée par zéro.</li><li>Un même joueur peut apparaître sous plusieurs orthographes selon les feuilles. Les fiches sont rapprochées (même équipe, même maillot, nom proche) puis relues par une personne avant d'être fusionnées. Un astérisque (*) signale un joueur pas encore rapproché.</li><li>Un joueur transféré garde une seule identité ; ses statistiques restent séparées par équipe.</li></ul>`) +
    section('Formules', `<p>Les stats par 40 minutes suivent la convention FIBA (matchs de 40 minutes). Les indicateurs avancés (eFG%, TS%, Four Factors, possessions, Offensive et Defensive Rating, Net Rating, usage) sont définis un par un, avec leurs limites, dans le <a href="#tab=glossary" data-goto="glossary">Lexique</a>.</p>`) +
    section('Modèles', `<ul><li><strong>ADN d'équipe et profils joueurs</strong> : analyse en composantes principales (ACP) puis regroupement K-means sur des statistiques standardisées. Les groupes décrivent des styles de jeu proches ; la qualité du regroupement (silhouette) est affichée, même quand elle est faible.</li><li><strong>HoopSalla Pro</strong> : probabilité avant match (validée match après match, sans regarder le futur) et facteurs de victoire (régression logistique sur les Four Factors). Ce sont des outils d'aide à l'analyse, pas des certitudes.</li><li>Avec une seule saison et une centaine de matchs, tous les modèles restent prudents ; ils gagneront en précision avec l'historique.</li></ul>`) +
    (REPORT_LINK ? section('Signaler une erreur', `<p>Un score, un nom ou une statistique vous semble faux ? Le bouton « Signaler une erreur », en bas de chaque écran, ouvre un signalement qui contient déjà l'adresse de la page. Indiquez la valeur correcte et, si possible, la source (feuille de match, photo, lien). Chaque signalement est vérifié avant correction.</p><p><a class="report-link" href="${esc(reportUrl('Méthode', href))}" rel="noopener" target="_blank">Signaler une erreur</a></p>`) : '') +
    `</div>`;
}

// Version arabe (même structure, mêmes chiffres calculés).
function methodScreenAr(data, season) {
  const c = coverage(data, season);
  const pct = c.players ? Math.round(100 * c.linked / c.players) : null;
  const date = c.lastDate ? new Date(c.lastDate + 'T12:00:00Z').toLocaleDateString('ar-TN-u-nu-latn', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) : '—';
  const kpi = (v, l) => `<div class="method-kpi"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`;
  return `<div class="method">` +
    section('باختصار', `<p>كل الإحصائيات مأخوذة من أوراق المباريات الرسمية (FIBA) للبطولة المحترفة. يتم إدخالها ثم مراقبتها قبل نشرها، ولا يُقدَّر أي رقم مكان معطى غير متوفر.</p>` +
      `<div class="method-kpis">${kpi(c.matches, 'مباراة ' + season)}${kpi(c.verified, 'ورقة إحصائيات كاملة ومُتحقَّق منها')}${kpi(c.lastRound ? (/^P/.test(c.lastTag) ? c.lastTag : 'الجولة ' + c.lastRound) : '—', 'آخر جولة مُدخلة')}${kpi(date, 'آخر مباراة')}${kpi(pct == null ? '—' : pct + ' %', 'لاعبون مُوحَّدو الهوية (' + c.linked + ' / ' + c.players + ')')}</div>`) +
    section('المصادر', `<ul><li><strong>المصدر الرئيسي</strong>: أوراق إحصائيات المباريات (FIBA) لكل لقاء، محفوظة بشكل خاص.</li><li><strong>مراجعة متقاطعة</strong>: مصدر عمومي للنتائج والرزنامة وكتابة الأسماء. النتيجة التي لا تظهر إلا في مصدر خارجي تبقى مؤقتة.</li><li>لا تُنشر أوراق المباريات كما هي، بل تُستخرج منها الإحصائيات فقط.</li></ul>`) +
    section('المراقبة قبل النشر', `<ul><li>يجب أن تساوي نتيجة كل فريق مجموع نقاط لاعبيه.</li><li>المعطى الغائب يبقى فارغًا («—») ولا يُعوَّض أبدًا بصفر.</li><li>قد يظهر نفس اللاعب بأكثر من كتابة حسب الأوراق. تُجمع البطاقات (نفس الفريق، نفس الرقم، اسم متقارب) ثم يراجعها شخص قبل دمجها. علامة (*) تعني لاعبًا لم يُوحَّد بعد.</li><li>اللاعب المنتقل يحتفظ بهوية واحدة، وتبقى إحصائياته منفصلة حسب الفريق.</li></ul>`) +
    section('المعادلات', `<p>الإحصائيات لكل 40 دقيقة تتبع معيار FIBA (مباراة من 40 دقيقة). المؤشرات المتقدمة (eFG% وTS% والعوامل الأربعة والاستحواذات والتقييم الهجومي والدفاعي وصافي التقييم ونسبة الاستخدام) معرّفة واحدًا واحدًا، مع حدودها، في <a href="#tab=glossary" data-goto="glossary">المعجم</a> (بالفرنسية).</p>`) +
    section('النماذج', `<ul><li><strong>هوية الفرق وملامح اللاعبين</strong>: تحليل المكوّنات الرئيسية (ACP) ثم تجميع K-means على إحصائيات موحَّدة. المجموعات تصف أساليب لعب متقاربة، وتُعرض جودة التجميع حتى عندما تكون ضعيفة.</li><li><strong>هوب سلة برو</strong>: احتمال الفوز قبل المباراة (مُختبر مباراة بعد مباراة دون النظر إلى المستقبل) وعوامل الفوز (انحدار لوجستي على العوامل الأربعة). هي أدوات مساعدة على التحليل وليست يقينًا.</li><li>بموسم واحد وحوالي مئة مباراة، تبقى كل النماذج حذرة، وستزداد دقتها مع تراكم المواسم.</li></ul>`) +
    `</div>`;
}

// English version (same structure, same computed numbers).
function methodScreenEn(data, season) {
  const c = coverage(data, season);
  const pct = c.players ? Math.round(100 * c.linked / c.players) : null;
  const date = c.lastDate ? new Date(c.lastDate + 'T12:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) : '—';
  const kpi = (v, l) => `<div class="method-kpi"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`;
  return `<div class="method">` +
    section('In short', `<p>Every statistic comes from the official FIBA box scores of the Tunisian Pro A. They are imported, checked, then published; no number is ever estimated in place of missing data.</p>` +
      `<div class="method-kpis">${kpi(c.matches, 'games ' + season)}${kpi(c.verified, 'complete, validated box scores')}${kpi(c.lastRound ? (/^P/.test(c.lastTag) ? c.lastTag : 'MD' + c.lastRound) : '—', 'latest matchday imported')}${kpi(date, 'latest game')}${kpi(pct == null ? '—' : pct + ' %', 'players with a unified identity (' + c.linked + ' / ' + c.players + ')')}</div>`) +
    section('Sources', `<ul><li><strong>Main source</strong>: the FIBA box score of every game, kept privately.</li><li><strong>Cross-check</strong>: a public results source for scores, schedules and name spelling. A score seen only on an external source is provisional and marked † in the standings.</li><li>Box score files are never published as such; only the statistics are extracted.</li></ul>`) +
    section('Checks before publication', `<ul><li>Each team’s score must equal the sum of its players’ points.</li><li>Missing data stays empty (“—”); it is never replaced by zero.</li><li>The same player can appear under several spellings across box scores. Records are matched (same team, same jersey, similar name) and reviewed by a person before being merged. An asterisk (*) marks a player not matched yet.</li><li>A transferred player keeps one identity; their statistics stay split by team.</li></ul>`) +
    section('Formulas', `<p>Per-40-minute stats follow the FIBA convention (40-minute games). Advanced metrics (eFG%, TS%, Four Factors, possessions, offensive and defensive rating, net rating, usage) are defined one by one, with their limits, in the <a href="#tab=glossary" data-goto="glossary">Glossary</a> (in French).</p>`) +
    section('Models', `<ul><li><strong>Team DNA and player profiles</strong>: principal component analysis (PCA) then K-means clustering on standardised statistics. Clusters describe similar playing styles; clustering quality (silhouette) is shown, even when it is weak.</li><li><strong>Season projection</strong>: 5,000 simulated seasons from opponent-adjusted point differentials and home advantage.</li><li><strong>HoopSalla Pro</strong>: pre-game win probability (validated game by game without looking ahead) and win factors (logistic regression on the Four Factors). These are analysis aids, not certainties.</li><li>With one season and about a hundred games, every model stays cautious and will gain accuracy as history builds up.</li></ul>`) +
    `</div>`;
}
