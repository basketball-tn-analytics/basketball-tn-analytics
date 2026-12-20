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

## Mise en forme

Sous-ensemble de Markdown, tout le reste est échappé : `## Titre`, `### Sous-titre`, listes `-` ou `1.`, citations `>`, `**gras**`, `*italique*`, `[lien](https://…)`.

## Liens dans le site

- Fiche match (vue Résumé) : « Analyses de ce match » si un article est lié au match.
- Page club (vue d'ensemble) : « Actualités du club » (clubs cochés ou match lié).
- Accueil : bloc « À la une » avec les trois derniers articles.
- Adresse partageable : `#tab=news&article=<adresse>`.

## Autres flux (synthèses automatiques)

`window.NewsFeed.register(fn)` : `fn(ctx)` renvoie des éléments `{id, kind, date, title, summary, html, match_id, team_codes}` affichés dans la même liste avec l'origine « Synthèse automatique ». `html` doit être construit et échappé par le module appelant.
