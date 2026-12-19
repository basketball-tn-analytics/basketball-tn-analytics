// Page « Méthode » publique : d'où viennent les chiffres, comment ils sont contrôlés, ce que disent les modèles.
// Les chiffres de couverture sont calculés à partir des données chargées, jamais saisis à la main.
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
    lastRound: matches.length ? Math.max(...matches.map(m => m.round_no ?? 0)) : null,
    lastDate: dates.at(-1) ?? null,
    players: players.size,
    linked: [...players].filter(p => linked.has(p)).length,
  };
}

// Lien « signaler une erreur » : ticket GitHub prérempli avec l'écran et l'adresse exacte de la page.
export function reportUrl(screen, href) {
  const body = `**Écran** : ${screen}\n**Adresse** : ${href}\n\n**Ce qui est faux** :\n\n**Valeur correcte et source (feuille de match, photo, lien)** :\n`;
  return `${REPO}/issues/new?` + new URLSearchParams({title: `[Erreur de données] ${screen}`, labels: 'erreur-donnees', body});
}

const frDate = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) : '—';
const section = (title, html) => `<section class="panel method-section"><h3>${esc(title)}</h3>${html}</section>`;

export function methodScreen(data, season, href) {
  const c = coverage(data, season);
  const pct = c.players ? Math.round(100 * c.linked / c.players) : null;
  const kpi = (v, l) => `<div class="method-kpi"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`;
  return `<div class="method">` +
    section('En bref', `<p>Toutes les statistiques viennent des feuilles de match FIBA officielles de la Pro A. Elles sont importées, contrôlées puis publiées ; aucun chiffre n'est estimé à la place d'une donnée manquante.</p>` +
      `<div class="method-kpis">${kpi(c.matches, 'matchs ' + season)}${kpi(c.verified, 'box scores complets validés')}${kpi(c.lastRound ? 'J' + c.lastRound : '—', 'dernière journée importée')}${kpi(frDate(c.lastDate), 'dernier match')}${kpi(pct == null ? '—' : pct + ' %', 'joueurs rapprochés (' + c.linked + ' / ' + c.players + ')')}</div>`) +
    section('Sources', `<ul><li><strong>Source principale</strong> : les feuilles de match FIBA (box scores) de chaque rencontre, conservées en privé.</li><li><strong>Contrôle croisé</strong> : <a href="https://tunisiabasket.com/" rel="noopener" target="_blank">Tunisia Basket</a> pour les scores, les calendriers et l'orthographe des noms. Un score vu seulement sur une source externe reste provisoire.</li><li>Les feuilles de match ne sont jamais publiées telles quelles ; seules les statistiques en sont extraites.</li></ul>`) +
    section('Contrôles avant publication', `<ul><li>Le score de chaque équipe doit être égal à la somme des points de ses joueurs.</li><li>Une donnée absente reste vide (« — ») : elle n'est jamais remplacée par zéro.</li><li>Un même joueur peut apparaître sous plusieurs orthographes selon les feuilles. Les fiches sont rapprochées (même équipe, même maillot, nom proche) puis relues par une personne avant d'être fusionnées. Un astérisque (*) signale un joueur pas encore rapproché.</li><li>Un joueur transféré garde une seule identité ; ses statistiques restent séparées par équipe.</li></ul>`) +
    section('Formules', `<p>Les stats par 40 minutes suivent la convention FIBA (matchs de 40 minutes). Les indicateurs avancés (eFG%, TS%, Four Factors, possessions, Offensive et Defensive Rating, Net Rating, usage) sont définis un par un, avec leurs limites, dans le <a href="#tab=glossary" data-goto="glossary">Lexique</a>.</p>`) +
    section('Modèles', `<ul><li><strong>ADN d'équipe et profils joueurs</strong> : analyse en composantes principales (ACP) puis regroupement K-means sur des statistiques standardisées. Les groupes décrivent des styles de jeu proches ; la qualité du regroupement (silhouette) est affichée, même quand elle est faible.</li><li><strong>Espace pro</strong> : probabilité avant match (validée match après match, sans regarder le futur) et facteurs de victoire (régression logistique sur les Four Factors). Ce sont des outils d'aide à l'analyse, pas des certitudes.</li><li>Avec une seule saison et une centaine de matchs, tous les modèles restent prudents ; ils gagneront en précision avec l'historique.</li></ul>`) +
    section('Signaler une erreur', `<p>Un score, un nom ou une statistique vous semble faux ? Le bouton « Signaler une erreur », en bas de chaque écran, ouvre un signalement qui contient déjà l'adresse de la page. Indiquez la valeur correcte et, si possible, la source (feuille de match, photo, lien). Chaque signalement est vérifié avant correction.</p><p><a class="report-link" href="${esc(reportUrl('Méthode', href))}" rel="noopener" target="_blank">Signaler une erreur</a></p>`) +
    `</div>`;
}
