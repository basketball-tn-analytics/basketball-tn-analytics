# Actualités : articles rédigés et analyses de matchs

Onglet public « Actualités » (`public/news.js`), page de rédaction `/redaction.html` (mot de passe administrateur), API `/api/news`, table `news_articles` (migration `20261220130000_news_articles.sql`).

## Règles éditoriales

- Chaque article affiche son **auteur**, sa **date de publication** et son **origine** :
  - `redaction` : texte écrit par une personne ;
  - `synthese` : synthèse des feuilles de match (rédaction assistée), relue par une personne avant publication ;
  - les synthèses automatiques d'autres modules s'affichent avec l'origine « Synthèse automatique » (voir plus bas).
- Un **brouillon** n'est visible que de l'administrateur (dans l'onglet et sur la page de rédaction). Le public, les comptes club et le cache CDN ne reçoivent que les articles publiés.
- La date de publication est fixée à la première publication. Une correction après publication se signale dans la **note de correction**, visible des lecteurs, et la date de mise à jour s'affiche.
- Texte français obligatoire, arabe et anglais facultatifs. Sans traduction, le site affiche le français et prévient le lecteur. Le texte d'un article n'est jamais retraduit automatiquement (`data-no-tr`).
- Image de couverture : affichée seulement si ses droits sont vérifiés et son crédit indiqué.
- Le site ne cite pas de source externe de résultats dans les articles ; les chiffres viennent des feuilles de match validées.
- Mode « scores masqués » : les titres et le contenu des analyses liées à un match sont cachés tant que le lecteur ne choisit pas de les afficher.

- Type `international` : l'essentiel hors championnat (Coupe du monde 2027 au Qatar et ses qualifications, NBA si l'information est majeure, EuroLeague de temps en temps). Le championnat reste la priorité.

## Mise en forme

Sous-ensemble de Markdown, tout le reste est échappé : `## Titre`, `### Sous-titre`, listes `-` ou `1.`, citations `>`, `**gras**`, `*italique*`, `[lien](https://…)`.

### Graphiques (analyses avancées)

Un bloc commençant par une ligne ` ```graphique ` et finissant par ` ``` `, avec un objet JSON entre les deux (`public/newscharts.js`). À écrire dans chaque langue. Le bloc est échappé et contrôlé : un JSON invalide affiche un message, visible dans l'aperçu de la rédaction. Champs communs : `type`, `title` (obligatoires), `sub`, `note`.

| `type` | Usage | Données |
|---|---|---|
| `tiles` | 1 à 4 chiffres clés | `items: [{value, label, note}]` |
| `parts` | décomposition d'un total (3 parts max, valeurs positives) | `series: [noms]`, `rows: [[clé, [valeurs], total?]]`, `signed` |
| `scatter` | profils de toutes les équipes, centrés sur zéro | `x`, `y`, `points: [[nom, x, y]]`, `mark: [noms]` |
| `columns` | évolution match par match, positive ou négative | `series: [normal, mis en évidence]`, `rows: [[étiquette, valeur, 1 si mis en évidence, détail]]` |
| `bars` | classement d'une valeur | `rows: [[nom, valeur]]`, `mark` |

Une clé, un point ou un adversaire (`détail` de `columns`) qui est le sigle d'un club affiche son logo.

Logos dans l'article : les clubs cochés (`team_codes`) ont leur logo en bandeau (sans image de couverture ni match lié) et devant leur sigle écrit en **gras**. L'aperçu de la rédaction ne charge pas les logos.

Les chiffres viennent des feuilles de match ; le nombre de feuilles utilisées est indiqué dans l'article ou dans `note`.

## Liens dans le site

- Fiche match (vue Résumé) : « Analyses de ce match » si un article est lié au match.
- Page club (vue d'ensemble) : « Actualités du club » (clubs cochés ou match lié).
- Accueil : bloc « À la une » avec les trois derniers articles.
- Dans l'application, l'article ouvert garde l'adresse `#tab=news&article=<adresse>` ; le lien copié ou partagé est celui de sa page.

## Pages des articles, moteurs de recherche et assistants d'IA

L'application s'affiche en JavaScript : sans page rendue par le serveur, ni Google ni les assistants d'IA ne lisent les articles. `api/pages.js` (réécritures dans `vercel.json`, rendu dans `api/_lib/pages.js`) sert :

- `/article/<adresse>`, `/ar/article/<adresse>`, `/en/article/<adresse>` : texte complet, titre et description propres, aperçu de partage, `canonical`, `hreflang` et données structurées `NewsArticle`. Une langue sans traduction renvoie à la page française ;
- `/articles`, `/ar/articles`, `/en/articles` : tous les articles publiés ;
- `/sitemap.xml` et `/llms.txt`, à jour tout seuls. `public/robots.txt` ouvre le site à tous les robots.

### Couverture de partage (Facebook, WhatsApp, X)

`/couverture/<fr|ar|en>/<adresse>` renvoie une image PNG 1200 × 630 dessinée à la demande par `api/_lib/cover.js` : type, titre et logos des clubs cochés (droits vérifiés). Facebook sur mobile la recadre en carré : le contenu reste dans les 630 px du centre (à respecter aussi pour une image saisie dans la rédaction). Après un changement de dessin, augmenter `DESIGN` dans `api/_lib/pages.js`. Rien à préparer : elle existe dès la publication et suit les corrections du titre. Une image saisie dans la rédaction (droits vérifiés) la remplace. Les images préparées à la main (1200 × 630, droits obtenus) sont dans `public/couvertures/`, à saisir avec leur adresse complète. En cas d'échec, l'image générale `og-image.png` est servie. Nouveau club ou logo modifié : ajouter aussi son PNG (200 px au plus) dans `api/_lib/cover/clubs/`, car le moteur de dessin ne lit pas le WebP. Un lien déjà partagé garde son ancien aperçu tant qu'il n'est pas relu par le [débogueur de partage](https://developers.facebook.com/tools/debug/) de Facebook.

Un brouillon n'apparaît dans aucune de ces pages. Changer l'adresse d'un article publié casse les liens déjà partagés. Les analyses générées (`analyse-j…`, `bilan-j…`) n'ont pas encore de page. Les pages des joueurs, des clubs et du classement sont décrites dans [pages-publiques.md](pages-publiques.md).

## Autres flux (synthèses automatiques)

`window.NewsFeed.register(fn)` : `fn(ctx)` renvoie des éléments `{id, kind, date, title, summary, html, match_id, team_codes}` affichés dans la même liste avec l'origine « Synthèse automatique ». `html` doit être construit et échappé par le module appelant.

## Bilans de journée (générés)

`public/roundstory.js` construit un article « Bilan de journée » pour chaque journée de la saison affichée qui compte au moins deux feuilles de match validées : résultats, chiffres clés (points par match, écart moyen, victoires à domicile, adresse à 2 pts, 3 pts et aux lancers francs, match le plus serré, plus large victoire, retournements), meilleures équipes, cinq de la journée (évaluation FIBA) et tête du classement après la journée (feuilles + résultats externes des matchs sans feuille, comme la page Classement). Graphiques : tuiles de chiffres clés, écart de chaque match, cinq de la journée. Adresse `bilan-j<journée>-<saison>`. Le mode « scores masqués » cache ces bilans.

## Articles tirés des annonces de la FTBB

Le site n'affiche pas les annonces de la FTBB telles quelles (décision du 20/12/2026).

- Articles de la rédaction tirés d'une annonce FTBB : texte réécrit (jamais copié), source citée en fin d'article et dans `sources`, enregistrés en brouillon puis relus et publiés depuis /redaction.html.
- Bloc « Sources » : chaque document y porte le titre du lien qui le cite dans le texte de l'article. Donner donc un vrai titre à chaque lien (« communiqué du 13 décembre », pas « ftbb.org.tn ») ; à défaut, le site affiche le domaine et la date de l'adresse, ou un numéro.
