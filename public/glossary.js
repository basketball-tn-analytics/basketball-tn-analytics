// Lexique des indicateurs du dashboard.
// Chaque formule décrit le calcul réellement effectué dans dashboard.js.
// Champs : id (clé de colonne quand elle existe), cat, abbr, name, formula, read (interprétation), limits.
export const glossaryCats=[
 ['base','Statistiques de base'],
 ['shoot','Tir et efficacité'],
 ['rate','Volume et rythme'],
 ['team','Ratings et Four Factors (équipe)'],
 ['player','Indicateurs avancés (joueur)'],
 ['impact','Impact collectif'],
 ['rank','Classement'],
 ['method','Méthode et lecture']
];
export const glossary=[
 // Base
 {id:'games',cat:'base',abbr:'MJ',name:'Matchs joués',formula:'Nombre de matchs avec temps de jeu > 0 dans un box score vérifié.',read:'Taille de l’échantillon. En dessous de 5 matchs, toutes les moyennes restent fragiles.',limits:'Les DNP (non entré en jeu) ne comptent pas comme un match joué à 0.'},
 {id:'seconds_played',cat:'base',abbr:'MIN',name:'Minutes',formula:'Secondes jouées ÷ 60, en moyenne par match joué (ou en total).',read:'Indique le rôle donné par le coach. Un match de 40 minutes représente 200 minutes-joueur par équipe.',limits:'Prolongations incluses (5 minutes chacune).'},
 {id:'points',cat:'base',abbr:'PTS',name:'Points',formula:'2 × 2PM + 3 × 3PM + LF réussis.',read:'Volume de scoring. Le volume seul ne dit rien de l’efficacité : à lire avec TS%.',limits:'Une moyenne élevée peut venir d’un gros temps de jeu ; comparer aussi PTS /36.'},
 {id:'reb',cat:'base',abbr:'REB',name:'Rebonds',formula:'Rebonds offensifs (OREB) + rebonds défensifs (DREB).',read:'Les rebonds offensifs donnent une seconde possession ; les défensifs terminent celle de l’adversaire.',limits:'Dépend du nombre de tirs manqués dans le match : voir REB% pour une comparaison juste.'},
 {id:'assists',cat:'base',abbr:'AST',name:'Passes décisives',formula:'Passes menant directement à un panier, selon la feuille FIBA.',read:'Mesure la création pour les coéquipiers.',limits:'Attribution par l’officiel de table, variable selon les salles.'},
 {id:'steals',cat:'base',abbr:'STL',name:'Interceptions',formula:'Ballons récupérés sur l’adversaire.',read:'Activité défensive sur les lignes de passe.',limits:'Ne mesure pas la défense globale (placement, aides, contestation).'},
 {id:'blocks',cat:'base',abbr:'BLK',name:'Contres',formula:'Tirs adverses contrés.',read:'Protection du cercle.',limits:'Un joueur peut dissuader les tirs sans contrer.'},
 {id:'turnovers',cat:'base',abbr:'TOV',name:'Balles perdues',formula:'Possessions perdues sans tir (passe interceptée, marcher, 24 s…).',read:'Plus c’est bas, mieux c’est, mais un porteur de balle en perd mécaniquement plus. Lire avec TOV% et AST/TO.',limits:'Classé par volume dans le Leaderboard, pas comme une qualité.'},
 {id:'plus_minus',cat:'base',abbr:'+/-',name:'Plus/moins',formula:'Points marqués − points encaissés par l’équipe pendant que le joueur est sur le terrain (feuille FIBA).',read:'Positif : l’équipe a gagné ses minutes. Très bruité sur un seul match.',limits:'Dépend des coéquipiers et adversaires présents en même temps.'},
 {id:'efficiency',cat:'base',abbr:'EFF',name:'Évaluation FIBA',formula:'PTS + REB + AST + STL + BLK − tirs manqués − LF manqués − TOV (valeur officielle de la feuille).',read:'Résumé rapide de la contribution statistique.',limits:'Favorise le volume ; vide (—) si absente du rapport, jamais remplacée par 0.'},
 // Tir
 {id:'fg_pct',cat:'shoot',abbr:'FG%',name:'Réussite aux tirs',formula:'(2PM + 3PM) ÷ (2PA + 3PA), sur les tirs cumulés.',read:'Réussite brute, sans valoriser le tir à 3 points.',limits:'Toujours calculé sur le cumul, jamais en moyenne des % par match. Minimum 5 tentatives dans les classements.'},
 {id:'tp_pct',cat:'shoot',abbr:'3P%',name:'Réussite à 3 points',formula:'3PM ÷ 3PA.',read:'Adresse de loin. Sur peu de tentatives, très instable.',limits:'Seuil de 20 tentatives pour les percentiles.'},
 {id:'ft_pct',cat:'shoot',abbr:'LF%',name:'Réussite aux lancers francs',formula:'LF réussis ÷ LF tentés.',read:'Bon indicateur de la qualité de shoot « pure ».',limits:'Seuil de 20 tentatives pour les percentiles.'},
 {id:'two_pct',cat:'shoot',abbr:'2P%',name:'Réussite à 2 points',formula:'2PM ÷ 2PA.',read:'Efficacité près du cercle et à mi-distance confondus.',limits:'La localisation des tirs n’est pas disponible : 2 points ≠ raquette.'},
 {id:'efg_pct',cat:'shoot',abbr:'eFG%',name:'Réussite effective',formula:'(FGM + 0,5 × 3PM) ÷ FGA.',read:'Comme FG%, mais un tir à 3 réussi vaut 1,5 tir à 2. Permet de comparer un shooteur et un intérieur.',limits:'Ignore les lancers francs.'},
 {id:'ts_pct',cat:'shoot',abbr:'TS%',name:'True Shooting',formula:'PTS ÷ (2 × (FGA + 0,44 × FTA)).',read:'Meilleur résumé de l’efficacité au scoring : points produits par tentative, LF compris. Comparer au percentile ligue affiché.',limits:'0,44 est une approximation de la part des LF qui terminent une possession.'},
 {id:'three_rate_pct',cat:'shoot',abbr:'3PAr',name:'Part de tirs à 3 points',formula:'3PA ÷ FGA.',read:'Profil de tir : élevé = jeu extérieur.',limits:'Décrit un choix, pas une qualité.'},
 {id:'ft_rate_pct',cat:'shoot',abbr:'FTr',name:'Taux de lancers francs',formula:'FTA ÷ FGA.',read:'Capacité à provoquer des fautes et à aller sur la ligne.',limits:'FTM/FGA (lancers réussis par tir) sert dans les Four Factors.'},
 // Volume
 {id:'per36',cat:'rate',abbr:'/36',name:'Par 36 minutes',formula:'Total × 36 ÷ minutes jouées (calculé en secondes : total × 2160 ÷ secondes).',read:'Compare titulaires et remplaçants à temps de jeu égal.',limits:'Sur moins de 100 minutes, les valeurs /36 explosent : vérifier MIN.'},
 {id:'possessions',cat:'rate',abbr:'POSS',name:'Possessions estimées',formula:'FGA + 0,44 × FTA − OREB + TOV, calculé pour chaque équipe ; possessions du match = moyenne des deux équipes.',read:'Base de tous les ratings « pour 100 possessions ».',limits:'Estimation box score : pas de play-by-play.'},
 {id:'pace',cat:'rate',abbr:'Pace',name:'Rythme /40',formula:'Possessions ÷ (minutes équipe ÷ 200), soit les possessions pour 40 minutes.',read:'Élevé = match rapide, beaucoup de possessions. Explique des totaux de points gonflés.',limits:'Prolongations ramenées à 40 minutes.'},
 {id:'bh36',cat:'rate',abbr:'BH',name:'Indice de gestion de balle',formula:'2 × AST − TOV (par match, ou /36).',read:'Indicateur maison : récompense la création et pénalise les pertes. Élevé = meneur fiable.',limits:'Pondération 2:1 choisie par le projet, pas une norme officielle.'},
 {id:'ast_tov',cat:'rate',abbr:'AST/TO',name:'Ratio passes / pertes',formula:'Passes décisives ÷ balles perdues (cumulés).',read:'Au-dessus de 2, un porteur de balle protège bien le ballon.',limits:'Seuil : au moins 5 pertes pour être classé.'},
 // Équipe
 {id:'ortg',cat:'team',abbr:'ORtg',name:'Offensive Rating',formula:'100 × points marqués ÷ possessions.',read:'Points marqués pour 100 possessions : efficacité offensive indépendante du rythme.',limits:'Calculé sur les lignes d’équipe disponibles.'},
 {id:'drtg',cat:'team',abbr:'DRtg',name:'Defensive Rating',formula:'100 × points encaissés ÷ possessions.',read:'Plus c’est bas, meilleure est la défense.',limits:'Inclut l’effet de la qualité offensive des adversaires rencontrés.'},
 {id:'netrtg',cat:'team',abbr:'Net',name:'Net Rating',formula:'ORtg − DRtg.',read:'Meilleur résumé de la force d’une équipe : +5 = 5 points de mieux que l’adversaire pour 100 possessions.',limits:'Non ajusté au calendrier (force des adversaires).'},
 {id:'four_factors',cat:'team',abbr:'4F',name:'Four Factors',formula:'eFG% (tir), TOV pour 100 possessions (pertes), ORB% (rebond offensif), FTM/FGA (lancers).',read:'Les quatre leviers qui expliquent la plupart des victoires. Comparer chaque facteur de l’équipe à celui de ses adversaires.',limits:'Le poids relatif des facteurs n’est pas modélisé ici.'},
 {id:'tov_pct',cat:'team',abbr:'TOV%',name:'Taux de pertes',formula:'TOV ÷ (FGA + 0,44 × FTA + TOV).',read:'Part des actions terminées par une perte. Plus bas = mieux.',limits:'Version joueur : mêmes actions, à l’échelle du joueur.'},
 {id:'orb_pct',cat:'team',abbr:'OREB%',name:'Rebond offensif (équipe)',formula:'OREB ÷ (OREB + DREB adverses).',read:'Part des tirs manqués récupérés en attaque.',limits:'—'},
 {id:'drb_pct',cat:'team',abbr:'DREB%',name:'Rebond défensif (équipe)',formula:'DREB ÷ (DREB + OREB adverses).',read:'Capacité à finir les possessions adverses.',limits:'—'},
 {id:'ast_fgm_pct',cat:'team',abbr:'AST/FGM',name:'Paniers assistés',formula:'AST ÷ paniers réussis.',read:'Élevé = jeu collectif ; bas = isolation ou jeu de transition individuel.',limits:'Dépend de la générosité de la table de marque.'},
 {id:'ast100',cat:'team',abbr:'AST/100',name:'Passes pour 100 possessions',formula:'100 × AST ÷ possessions.',read:'Création collective, indépendante du rythme.',limits:'—'},
 // Joueur
 {id:'usg_pct',cat:'player',abbr:'USG%',name:'Usage estimé',formula:'Actions du joueur ÷ (actions de l’équipe × part du temps de jeu). Actions = FGA + 0,44 × FTA + TOV ; part du temps = secondes du joueur ÷ (secondes équipe ÷ 5).',read:'Part des possessions qu’il termine quand il est sur le terrain. ≈ 20 % = rôle moyen ; 30 % et plus = option offensive principale.',limits:'Mesure le volume, pas la qualité, ni le temps de balle en main.'},
 {id:'ast_pct',cat:'player',abbr:'AST%',name:'Passes estimées',formula:'AST ÷ (part du temps × paniers de l’équipe − paniers du joueur).',read:'Part des paniers des coéquipiers qu’il a servis pendant son temps de jeu.',limits:'Estimation box score.'},
 {id:'trb_est_pct',cat:'player',abbr:'REB%',name:'Rebonds estimés',formula:'Rebonds du joueur ÷ (part du temps × rebonds disponibles des deux équipes). Même calcul pour OREB% et DREB%.',read:'Part des rebonds captés quand il joue ; corrige l’effet du temps de jeu et du rythme.',limits:'Estimation box score.'},
 {id:'pts_share_pct',cat:'player',abbr:'%PTS',name:'Part des points de l’équipe',formula:'Points du joueur ÷ points de l’équipe dans ses matchs. Même logique pour la part des tirs, des passes et des actions.',read:'Dépendance de l’équipe à ce joueur.',limits:'Une part élevée n’est pas forcément positive.'},
 {id:'def36',cat:'player',abbr:'Activité déf.',name:'STL + BLK + DRB /36',formula:'(Interceptions + contres + rebonds défensifs) × 36 ÷ minutes.',read:'Activité défensive visible dans le box score.',limits:'Ce n’est pas une note de défense globale.'},
 // Impact
 {id:'onoff40',cat:'impact',abbr:'ON−OFF',name:'Différentiel sur/hors terrain /40',formula:'ON = 40 × somme des +/- ÷ minutes jouées. OFF = 40 × (écart final − +/- du joueur) ÷ minutes sur le banc. ON−OFF = ON − OFF.',read:'Positif : l’équipe fait mieux quand il joue. Indique une association, pas une cause.',limits:'Minimum 100 minutes de chaque côté. Non ajusté aux coéquipiers et adversaires ; ce n’est pas un Net Rating par 100 possessions.'},
 {id:'hhi',cat:'impact',abbr:'HHI',name:'Concentration offensive',formula:'Somme des carrés des parts d’actions de chaque joueur dans le match (indice de Herfindahl-Hirschman).',read:'Proche de 1 / nombre de joueurs = attaque partagée ; élevé = attaque centrée sur peu de joueurs.',limits:'Calculé seulement si toutes les identités du match sont rapprochées et que les minutes concordent.'},
 {id:'effective',cat:'impact',abbr:'Joueurs eff.',name:'Nombre effectif de joueurs',formula:'1 ÷ HHI.',read:'« Combien de joueurs portent vraiment l’attaque » : 5 = très partagé, 3 = concentré.',limits:'—'},
 {id:'usage_split',cat:'impact',abbr:'Haut/bas usage',name:'Comparaison selon l’usage',formula:'Matchs séparés au seuil choisi (médiane du joueur ou 20/25/30 %) : haut = strictement au-dessus, bas = inférieur ou égal.',read:'Montre si l’équipe et les coéquipiers performent mieux quand le joueur prend plus ou moins de responsabilités.',limits:'Corrélation descriptive : adversaires, absences et score influencent l’usage.'},
 // Classement
 {id:'win_pct',cat:'rank',abbr:'%',name:'Pourcentage de victoires',formula:'Victoires ÷ matchs joués.',read:'Critère de tri principal du classement indicatif.',limits:'Départage officiel (confrontations directes) non appliqué.'},
 {id:'gb',cat:'rank',abbr:'Écart',name:'Matchs de retard (GB)',formula:'((V du 1er − V) + (D − D du 1er)) ÷ 2.',read:'Nombre de victoires à « rattraper » sur le leader.',limits:'—'},
 {id:'fiba_pts',cat:'rank',abbr:'Pts',name:'Points au classement',formula:'2 par victoire, 1 par défaite (barème FIBA).',read:'Format du classement officiel.',limits:'Forfaits (0 point) non distingués dans les données.'},
 {id:'diff',cat:'rank',abbr:'Diff',name:'Différentiel moyen',formula:'(Points marqués − points encaissés) ÷ matchs.',read:'Souvent plus prédictif que le bilan sur un petit nombre de matchs.',limits:'Un match à gros écart pèse lourd.'},
 {id:'streak',cat:'rank',abbr:'Série / 5 derniers',name:'Forme',formula:'Série : victoires (V) ou défaites (D) consécutives en cours. 5 derniers : résultats des 5 derniers matchs.',read:'Dynamique récente.',limits:'Très sensible au calendrier.'},
 {id:'race',cat:'rank',abbr:'Bilan V−D',name:'Course au classement',formula:'Victoires − défaites cumulées après chaque journée.',read:'Au-dessus de 0 : plus de victoires que de défaites. La pente montre les séries.',limits:'—'},
 // Méthode
 {id:'percentile',cat:'method',abbr:'P',name:'Percentile ligue',formula:'Part des joueurs éligibles dont la valeur est inférieure ou égale (inversé pour TOV%). Éligible : au moins 5 matchs et 100 minutes, plus un seuil de tentatives selon l’indicateur.',read:'P90 = meilleur que 90 % des joueurs éligibles de la saison et de la phase choisies.',limits:'Dépend de la population : change avec les filtres saison et phase.'},
 {id:'roles',cat:'method',abbr:'Profils',name:'Étiquettes de profil',formula:'Attribuée si le joueur est au moins P75 sur les deux indicateurs du profil (ex. Scorer = PTS /36 et TS%).',read:'Résumé rapide du style de jeu.',limits:'Règles descriptives, pas un classement de valeur.'},
 {id:'radar_index',cat:'method',abbr:'Indice 100',name:'Indice du radar',formula:'100 × valeur du joueur ÷ moyenne de la référence (équipe ou championnat), plafonné à 250.',read:'100 = dans la moyenne ; 150 = 50 % au-dessus.',limits:'Une référence nulle rend l’axe indisponible.'},
 {id:'coverage',cat:'method',abbr:'Couverture',name:'Couverture des données',formula:'Matchs importés et box scores vérifiés, affichés sous le titre de chaque page.',read:'Les stats joueurs ne portent que sur les box scores vérifiés ; les identités non rapprochées sont marquées *.',limits:'Une valeur manquante s’affiche « — » et n’est jamais remplacée par 0.'}
];
