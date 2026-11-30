# Modèles (`/api/models`)

Endpoint serveur en lecture seule, protégé par le même mot de passe que `/api/stats` (Basic `basketball:<DASHBOARD_PASSWORD>`). Il lit Supabase côté serveur. Aucune clé n'est envoyée au navigateur et aucune écriture n'a lieu. Les calculs sont faits à la demande, sans cache (`Cache-Control: private, no-store`).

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
