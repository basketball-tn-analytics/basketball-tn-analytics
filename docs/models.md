# Modèles (`/api/models`)

Endpoint serveur en lecture seule, avec le même accès que `/api/stats` (Basic `basketball:<DASHBOARD_PASSWORD>`) ; si `PUBLIC_ACCESS=1`, `team-dna` et `player-dna` répondent aussi sans mot de passe (mis en cache), les autres modèles restent pro. Il lit Supabase côté serveur. Aucune clé n'est envoyée au navigateur et aucune écriture n'a lieu. Les calculs sont faits à la demande ; les réponses pro ne sont jamais mises en cache (`Cache-Control: private, no-store`).

## `GET /api/models?kind=team-dna&season=2026-2027&phase=all`
Code : `api/_lib/teamdna.js` (module pur, testé dans `tests/unit.mjs`).

**Grain.** Une observation correspond à une équipe dans un match final de la saison, et de la phase si elle est choisie. Les profils d'équipes (`teams`) sont des moyennes de ces observations, projetées sur les mêmes axes. Les clusters restent au grain équipe-match : on ne mélange pas les deux grains.

**Indicateurs** (box score équipe ; les possessions du match sont la moyenne des deux équipes) :
- Rythme /40 = possessions × 12 000 ÷ secondes équipe.
- 3PA/FGA.
- AST/FGM.
- TOV /100 possessions du match (moyenne des deux équipes, même convention que le rythme et les ratings ; le TOV% des Four Factors du dashboard reste TOV ÷ (FGA + 0,44 × FTA + TOV) de l'équipe).
- OREB% = OREB ÷ (OREB + DREB adverse).
- FTA/FGA.
- eFG% = (FGM + 0,5 × 3PM) ÷ FGA.

**Exclusions** (tracées dans `coverage.excluded_detail`, avec la raison) :
- box score de l'équipe ou de l'adversaire incomplet ;
- aucun tir réussi ou tenté ;
- anomalie AST > FGM ;
- possessions non positives ;
- dénominateur OREB% nul ;
- durée de jeu manquante (pas de repli silencieux à 12 000 secondes).

**Méthode.**
- Standardisation z-score (écart-type de population) sur le périmètre choisi.
- ACP par décomposition propre de la matrice de corrélation (méthode de Jacobi). Le signe de chaque composante est fixé pour que son plus gros poids soit positif.
- K-means++ : 20 initialisations, graine 42, k de 2 à 6. Le k retenu est celui de la meilleure silhouette moyenne.
- Qualité de la séparation : faible sous 0,25, modérée sous 0,5, forte au-delà.
- Moins de 20 observations : `status: "insufficient"`.

**Réponse** (`status: "ok"`) :
- Description du modèle : `model_version`, `grain`, `season`, `phase`, `data_cutoff` (date du dernier match), `computed_at`, `features`, `coverage`, `method`, `standardization`.
- ACP : `pca.explained_variance`, `pca.eigenvalues`, `pca.loadings` (indicateur → poids par composante).
- Clustering : `kmeans.k`, `kmeans.silhouette`, `kmeans.quality`, `kmeans.candidates` (silhouette et inertie pour chaque k), `kmeans.clusters` (id, étiquette descriptive, effectif, centroïde en z).
- `observations` : match_id, team_code, opponent, round_no, pc1, pc2, cluster_id.
- `teams` : team_code, n_games, pc1, pc2, z moyens, cluster_share.
- `limits` : avertissements à afficher.

**Limites.** Résultats descriptifs : ils n'attribuent aucune causalité et ne déclenchent aucune décision automatique. Les étiquettes de cluster décrivent les écarts du centroïde à la moyenne, pas un « style ». Si la silhouette est faible, l'interface l'affiche en premier.

## `GET /api/models?kind=win-factors&season=2026-2027&phase=all`
Code : `api/_lib/winfactors.js` (module pur, testé dans `tests/unit.mjs`). Panneau : Coaching, « Facteurs de victoire · modèle ».

**Question posée.** Qu'est-ce qui accompagne la victoire dans un match de Pro A ? Modèle **explicatif**, sur les statistiques du match lui-même : ce n'est pas une prédiction d'avant-match (voir `prediction`) ni une preuve de causalité.

**Grain.** Une observation = un match final, vu de l'équipe à domicile ; y = victoire à domicile. Variables = écarts du match (domicile − extérieur), en points de %. Un match ne compte qu'une fois (pas de doublon équipe/adversaire).

**Variables.**
- Four Factors : eFG%, TOV% = TOV ÷ (FGA + 0,44 × FTA + TOV), OREB% = OREB ÷ (OREB + DREB adverse), FTA/FGA. L'écart d'OREB% contient aussi le rebond défensif (DRB% = 100 − OREB% adverse).
- KPIs avancés : 3PA/FGA, AST/FGM, STL /100 possessions du match, BLK% (contres ÷ 2PA adverses), fautes /100 possessions.
- Écartés du modèle, avec la raison affichée : ORtg / DRtg / Net Rating (le score ramené aux possessions : le meilleur ORtg du match gagne toujours), TS% (redondant avec eFG% + FTA/FGA, VIF ≈ 29 sur les données réelles), DRB% (déjà dans l'écart OREB%), rythme (identique pour les deux équipes).

**Méthode.**
- Trois modèles : avantage du terrain seul (référence), Four Factors, Four Factors + KPIs avancés.
- Logistique L2 (IRLS) sur variables standardisées ; constante non pénalisée = avantage du terrain. λ choisi par validation croisée interne 5 plis dans {0,1 ; 0,3 ; 1 ; 3 ; 10 ; 30} (plancher 0,1 contre la quasi-séparation).
- Validation croisée stratifiée répétée 10 × 5 plis, **imbriquée** (λ choisi dans chaque pli d'entraînement), mêmes plis pour tous les modèles. Métriques : log loss, Brier, bien classés.
- Modèle principal, critère fixé à l'avance : Four Factors ; les KPIs avancés ne sont retenus que si leur gain de log loss dépasse 0,005 et 1,645 erreur type corrigée (Nadeau–Bengio, plis répétés).
- Incertitude : bootstrap des matchs (300 tirages, λ fixé), intervalles 5 %–95 % des coefficients et des leviers.
- Colinéarité : VIF de chaque écart du modèle avancé ; VIF de TS% s'il était ajouté.
- Duels descriptifs : quand une équipe fait mieux que son adversaire sur un indicateur, part des matchs gagnés (intervalle de Wilson à 90 %).

**Leviers par équipe** (modèle Four Factors) : 8 actions concrètes par match (±2 paniers à 2 points, ±3 pertes, ±3 rebonds, ±4 lancers francs, en attaque et en défense), converties en écart de facteur avec les volumes moyens de l'équipe. Effet = variation moyenne de la probabilité de gagner sur les matchs réels de l'équipe (domicile/extérieur compris), avec intervalle bootstrap, victoires en plus sur la saison et effet dans un match à 50/50. « Plus gros retard » : écart au top 25 % de la ligue sur chaque facteur, en attaque et en défense.

**Données réelles (2026-12-01, 88 matchs).** Validation croisée : terrain seul log loss 0,681 ; Four Factors 0,129 (95 % bien classés) ; avec KPIs 0,115 (96 %). Gain des KPIs 0,014 ± 0,029 : non significatif, Four Factors principal. eFG% et TOV% dominent, OREB% compte, FTA/FGA n'a pas d'effet propre. Côté KPIs, AST/FGM, BLK% (+) et 3PA/FGA (−, à eFG% égal) ont des intervalles qui excluent 0 ; STL non (déjà dans TOV%).

**Limites.** Association dans le match, pas causalité. Avec ~90 matchs, les intervalles sont larges ; les leviers sont des ordres de grandeur « toutes choses égales par ailleurs ». Les fautes incluent les fautes volontaires de fin de match.

## `GET /api/models?kind=prediction&season=2026-2027[&home=JSK&away=EST]`
Code : `api/_lib/predict.js`, testé dans `tests/unit.mjs`, dont un test de fuite temporelle.

**Règle anti-fuite.** Les caractéristiques d'un match ne viennent que des matchs joués **strictement avant** la date de coupure : un match du même jour n'est jamais utilisé. Aucun KPI du match prédit n'entre dans le modèle. La standardisation est apprise sur chaque fenêtre d'entraînement.

**Caractéristiques d'avant-match** (domicile moins extérieur) :
- écart Elo (/100) ;
- écart de Net Rating ;
- écarts nets (attaque moins concédé) d'eFG%, TOV%, OREB% et FTA/FGA.

Les moyennes sont rétrécies vers 0 (× n/(n+3)) pour les équipes qui ont peu de matchs.

**Modèles.**
- Elo : départ 1500, K 20, avantage domicile 60. Ces paramètres sont fixés a priori, pas ajustés sur les résultats testés.
- Référence Net Rating : logistique sur le seul écart de Net Rating.
- Logistique L2 (λ = 1) sur les 6 écarts. La constante, non pénalisée, représente l'avantage du terrain.

**Validation walk-forward par journée.**
- Chaque journée est prédite par des modèles entraînés sur les matchs joués avant sa première date, avec au moins 20 matchs d'entraînement.
- Un match compte pour une observation.
- Métriques : bons pronostics, Brier, log loss, calibration en 5 tranches.
- **Modèle principal** (`primary_model`), critère fixé à l'avance : le Brier le plus bas en validation walk-forward. La probabilité affichée en premier (`prediction.probability_home`) est la sienne ; les trois modèles restent visibles. Si ce n'est pas la logistique, un avertissement est placé en tête de `limits`.
- Validation de ChatGPT sur Supabase (2026-11-30, J7–J17, n = 62) : Elo 42/62, Brier 0,195 ; Net Rating 53/62, Brier 0,118 ; logistique 54/62, Brier 0,119. Le modèle principal est donc Net Rating sur les données réelles actuelles.

**Réponse.**
- Description : `status`, `model_version`, `data_cutoff`, `computed_at`, `method`, `features`, `coverage`.
- Validation : `validation.folds` (journée, coupure, n_train, n_test) et `validation.models.{elo,net,logistic}` (n, accuracy, correct, brier, log_loss, calibration).
- `limits` : avertissements à afficher.
- Avec `home` et `away`, `prediction` contient :
  - le scénario : `hypothetical: true`, `train_window`, `n_train` ;
  - les probabilités : `model`, `probability_home` (modèle principal), `by_model` ;
  - le détail : `inputs`, `games_before`, `coefficients`.
- Moins de 22 matchs finaux datés : `status: "insufficient"`.

**Limites.** Le résultat est une probabilité indicative pour un duel hypothétique, joué après la dernière date de données. Le modèle n'utilise aucune variable individuelle, donc il n'attribue aucun résultat à un joueur, et il ne déclenche aucune décision automatique.
