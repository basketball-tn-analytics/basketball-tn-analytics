# Pages publiques des joueurs, des clubs et du classement

Pages rendues par le serveur pour les moteurs de recherche, les aperçus de partage et les assistants d'IA, en français, arabe (`/ar/…`) et anglais (`/en/…`) :

- `/joueur/<adresse>` : moyennes, rangs, match par match, fiche ;
- `/club/<adresse>` : bilan, prochains matchs, joueurs, résultats, fiche, articles ;
- `/joueurs` : tous les joueurs par club ; `/classement` : classement de la Pro A.

Code : `api/pages.js` (lecture), `api/_lib/leaguepages.js` (rendu), `api/_lib/pageshell.js` (habillage commun avec les articles), `public/directory.js` (noms et adresses). Les calculs sont ceux de l'application (`public/boxscore.js`, `public/standings.js`). Ces pages sont dans `/sitemap.xml` et se mettent à jour avec la base.

## Qui a une page

Un joueur a une page s'il a une identité rapprochée, un nom lisible (prénom et nom séparés) et au moins un match joué sur une feuille validée. Un nom collé (`REGGIEBAKER`) n'a pas de page tant que `player_identity_links.canonical_name` n'est pas corrigé ; la page apparaît alors toute seule.

## Adresses

L'adresse vient du nom de la fiche (`player_profiles.full_name`, `team_profiles.full_name`), sinon du nom des feuilles. Deux joueurs du même nom reçoivent le code de leur club (`-css`, `-sn`). Quand un nom est corrigé, l'ancienne adresse redirige vers la nouvelle si elle correspond à une graphie connue d'un seul joueur ; `/club/ca` mène aussi au club.

Les valeurs saisies en français (poste, nationalité) ne s'affichent en arabe et en anglais que si leur traduction est dans `VALUES` ; palmarès et présentation restent sur la page française.
