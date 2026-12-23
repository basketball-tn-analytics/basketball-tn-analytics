# Dashboard MVP
Five screens: Leaderboard, Player Stats, Team Stats, Game Analysis (the four provided sketches) plus Collective Impact. Each screen also shows advanced box-score estimates (league percentiles, ratings per 100 possessions, Four Factors, ON/OFF). Default season 2026-2027 and team JSK.
 
## Preview
Static responsive frontend (vanilla JavaScript and CSS), Vercel serverless read-only API backed by Supabase REST. No third-party UI dependencies. No raw PDFs, credentials or database export in the repository.
 
Configure the following server-only environment variables in the dedicated preview project:
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- DASHBOARD_PASSWORD (strong random password; never reuse another password)
- PUBLIC_ACCESS (optional, `1` to open the public space)
- FAN_SALT (optional, secret used to hash fan tokens and IPs; defaults to the service key)
- RESEND_API_KEY (optional, Resend key limited to sending; turns on the fan email. FAN_MAIL_FROM overrides the sender `HoopSalla <code@hoopsalla.xyz>`, FAN_MAIL_DAILY the site-wide cap of 90 codes a day)

## Espace public et espace pro

Sans `PUBLIC_ACCESS`, tout le dashboard reste derrière le mot de passe (comportement d'origine).
Avec `PUBLIC_ACCESS=1`, `/api/stats` répond sans mot de passe (réponse `access: "public"`, mise en cache CDN 5 minutes) :

- Ouverts à tous : Classement, Stats (vues Leaders et Tableau complet), Joueurs, Équipes, Matchs, Lexique ; modèles `team-dna` et `player-dna`.
- Espace pro (mot de passe) : Scouting, Coaching, Impact collectif, modèles `prediction` et `win-factors`, page Validation et `/api/identity-review`.

Un mauvais mot de passe renvoie toujours 401, il ne retombe jamais sur le public. Les réponses pro restent `private, no-store`.
Pour revenir en arrière : supprimer la variable dans Vercel et redéployer.
 
Do not use NEXT_PUBLIC_ prefixes or commit secrets. The API refuses access unless all three variables are configured and the supplied password matches. Use HTTPS and Vercel deployment protection in addition to the password gate. Before a public launch, replace the shared password with individual authentication and add rate limiting and least-privilege database credentials. This preview is not a production security configuration.
 
## Espace fans (onglet Fans)

Ouvert à tous en mode public (ou dans l'espace pro). Cinq vues (`fview` dans l'adresse : `pred`, `mvp`, `team`, `board`, `me`) ; la page s'ouvre sur les pronostics tant qu'il en reste d'ouverts. Un choix (équipe, écart, MVP) est enregistré dès qu'on le touche. La tendance des fans n'apparaît qu'après le vote, pour ne pas l'influencer. « Mon 5 » et les pronostics d'une journée se partagent en image (`public/share.js`). Trois jeux, par journée :
- **MVP de chaque match** : un vote par appareil parmi les joueurs ayant joué (box score validé uniquement).
- **Équipe type de la journée** : 5 joueurs distincts ayant joué la journée ; à côté, le « 5 des stats » (meilleures évaluations) comme repère.
- **Pronostics** : vainqueur + écart facultatif sur les matchs du calendrier, clos au coup d'envoi. Barème : 3 points pour le bon vainqueur, +2 si l'écart est à 5 points près. Classement des pronostiqueurs (top 20, saison et dernière journée jouée) par code anonyme (`Fan XXXXX`), sans pseudo libre à modérer.

Votes MVP / équipe type ouverts jusqu'à minuit (heure de Tunis) 7 jours après le dernier match de la journée ; modifiables jusque-là.
Le calendrier des matchs à venir se saisit dans l'onglet Fans de l'espace pro (heure de Tunis) ; un match qui a des pronostics ne peut plus être retiré. Si seule la date est connue, cocher « Heure à confirmer » (`fixtures.time_tbc`) : le site n'affiche alors aucune heure, et l'heure saisie ne sert qu'à fermer les pronostics. Les journées de phase `playoffs` sont affichées J1, J2… comme sur le calendrier de la FTBB, même si `round_no` continue après la phase régulière.
Le résultat d'un pronostic est lu dans `matches` (final) par saison, journée, domicile, extérieur.

API : `GET /api/fans?season=` (résultats agrégés, cache CDN), `GET /api/fans?season=&mine=1` (votes de l'appareil), `POST /api/fans` (`action` = `mvp`, `team`, `predict` ; `fixture`, `fixture-delete` en pro). Profil facultatif : `action` = `profile` (pseudo unique et filtré par `api/_lib/nickname.js`, avatar, club) ; `profile-hide` (administration) masque un pseudo dans le classement, bouton visible dans Top fans. Sans pseudo, le classement montre le code « Fan XXXXX ». E-mail facultatif (`api/_lib/fanmail.js`) : `email-code` envoie un code à 6 chiffres, `email-verify` associe l'adresse au profil ou ouvre le profil qui l'a déjà, `email-unlink` la dissocie, `erase` efface toutes les données du fan. L'adresse n'est jamais enregistrée, seulement son empreinte ; changer `FAN_SALT` (ou la clé service s'il n'est pas défini) rend tous les profils introuvables. Tables `fan_emails`, `fan_devices`, `fan_email_codes` (migration `20261222233000_fan_emails.sql`). Tables : `fixtures`, `fan_mvp_votes`, `fan_team_votes`, `fan_predictions`, `fan_profiles` (migrations `supabase/migrations/20261219130000_fan_space.sql` et `20261222230000_fan_profiles.sql`, RLS sans politique, écriture seulement par l'API serveur).

Limites assumées : votes anonymes par jeton d'appareil (localStorage), donc contournables en vidant le navigateur ; un plafond de 20 bulletins par adresse IP et par cible limite le bourrage (l'IP n'est stockée que hachée). Les votes n'entrent dans aucune statistique ni modèle. Comptes fans (connexion) envisageables plus tard si les votes prennent de l'importance. Agrégation en JavaScript sur les lignes de la saison : à passer en vues SQL au-delà de quelques dizaines de milliers de bulletins.

## Classement et Stats (style NBA.com)
- **Classement** (écran d’accueil) : MJ, V, D, % de victoires, écart au premier (GB), points FIBA (2 V / 1 D), points marqués/encaissés par match, différentiel, bilans domicile/extérieur, 5 derniers matchs, série en cours, ORtg/DRtg/Net. Tri par % de victoires puis différentiel. Les départages officiels (confrontations directes) et les forfaits ne sont pas modélisés : classement indicatif. Basé sur les scores finaux de `matches` (status `final`), y compris les matchs dont le box score individuel n’est pas encore vérifié.
- **Stats** : tableau triable (clic sur l’en-tête), joueurs ou équipes, modes Par match / Totaux / Par 40 min (joueurs) / Avancées, filtre équipe, minimum de matchs, recherche instantanée. Joueurs : box scores vérifiés uniquement. Les valeurs manquantes sont affichées « — » et classées en dernier.

## Player Hub (onglet Player Stats)
- **Splits** : saison, domicile/extérieur, victoires/défaites, titulaire/remplaçant, 5 derniers matchs, phases. Écart de ±15 % à la moyenne de la saison signalé en couleur (pas sous 3 matchs, ni pour les minutes et le +/-).
- **Game log** : tous les matchs vérifiés, résultat et score, MIN à EFF, tirs réussis/tentés ; meilleur match de la saison encadré par statistique (à partir de 3 matchs).
- **Comparaison** jusqu’à 3 joueurs (champ « Comparer aussi à ») : base, tir, /40 et indicateurs avancés, meilleure valeur encadrée (volumes MJ, minutes, USG% non classés).

## Team Hub (onglet Team Stats)
- **ADN de l’équipe** : rang parmi les équipes sur 10 dimensions (rythme, ORtg, DRtg, eFG%, TOV%, OREB%, DREB%, FTA/FGA, 3PAr, AST/FGM) avec une étiquette descriptive.
- **Évolution du Net Rating** : barres par match + moyenne glissante sur 3 matchs.
- **Splits** (domicile/extérieur, V/D, 5 derniers, phases) et **game log** avec ratings et Four Factors par match.
- **ACP / clusters** : état « indisponible » explicite et liste des champs attendus de l’API ; aucun résultat simulé.

## Scouting adversaire (onglet Scouting)
- Choix de « Mon équipe » et de l’adversaire : bilan, Net Rating et forme des deux équipes, confrontations de la saison.
- **Forces et faiblesses** de l’adversaire : 3 meilleurs et 3 moins bons rangs sur les dimensions de l’ADN.
- **Duel des Four Factors** : l’attaque de chaque équipe face à ce que l’autre concède, comparées à la moyenne de la ligue (Avantage / Équilibré / Désavantage, écart combiné < 1 point = équilibré). Descriptif, pas prédictif.
- **Joueurs à surveiller** : top 6 aux points avec TS%, USG%, 3P% et profils.
- **Plan de match · KPI** : historique (notre saison, nos victoires, adversaire) séparé des **objectifs proposés** (notre niveau moyen dans nos victoires), à valider par le staff.
- Bouton **Imprimer** : feuille d’impression claire sans navigation ni filtres.

## Coaching (onglet Coaching)
- **Leviers de performance** : corrélation (r de Pearson, n affiché) entre l’écart de chaque facteur (eFG%, pertes, rebond offensif, LF/tir), le rythme, les passes /100 et l’écart final, sur toute la ligue et pour l’équipe choisie. Descriptif uniquement.
- **Dépendance offensive** : part des points et des actions par joueur, nombre effectif de joueurs, bilan selon que la 1re option dépasse sa médiane de points.
- **Titulaires et banc** : points, part du banc, TS% et minutes du banc, en victoires et en défaites (approximation des configurations).
- **Probabilité avant match** et **comparaison des cinq** : états « indisponible » explicites, avec les champs attendus (modèle validé chronologiquement, date d’arrêt des données ; play-by-play pour les cinq). Aucun résultat simulé.

## Navigation et robustesse
- Onglets en français, onglet actif signalé (`aria-current`) et ramené dans la zone visible sur mobile, lien d’évitement « Aller au contenu ».
- L’onglet et les filtres principaux sont conservés dans l’URL (`#tab=…&team=…`) : un lien partagé ou un rechargement rouvre la même vue après connexion. Aucune donnée sensible dans l’URL.
- Messages d’erreur explicites à la connexion : mot de passe (401), variables Vercel manquantes (503), base injoignable (502), réseau, réponse inattendue. État vide si aucun match n’est importé.
## Lexique
Onglet **Lexique** : 51 indicateurs regroupés en 8 catégories, chacun avec son calcul exact (tel que codé), sa lecture et ses limites ; recherche et filtre par catégorie. Les définitions vivent dans `public/glossary.js` (données seules, modifiables sans toucher au rendu). Les en-têtes du tableau Stats affichent la définition au survol.

## Graphiques
- **Course au classement** (Classement) : bilan cumulé victoires − défaites après chaque journée ; l’équipe mise en avant en bleu, les autres en gris (focus + contexte, pas de palette à 12 couleurs).
- **Top 10** (Stats) : barres classées sur la colonne triée, rouge pour les valeurs négatives ; barre de fond proportionnelle dans la colonne triée du tableau.
- **Écart par quart-temps** (barres divergentes, bleu domicile / rouge extérieur) et **évolution du score** cumulé par quart-temps (Game Analysis).
- Infobulles au survol sur tous ces graphiques. Couleurs issues d’une palette validée pour le daltonisme sur fond sombre ; l’identité n’est jamais portée par la couleur seule (légende + étiquettes directes).

## Analytical definitions
- Averages over played games, not roster appearances. DNP excluded from averages.
- FG%, 3P%, FT%, eFG% and TS% computed from cumulative attempts, not an average of per-game percentages.
- Radar index 100 = average of selected reference population, capped at 250 for display; missing values are not silently treated as zero. Turnovers shown as volume, not a positive performance indicator.
- Leaderboard default minimum three games; shooting percentage minimum five attempts. Filters: season, phase, team; competition fixed to Pro A Tunisia in MVP.
- Team aggregates use the available team rows; player aggregates use verified box scores only. Canonical player mappings are used when available; unresolved players are flagged on leaderboard. League-wide ranks remain provisional.
- Game page shows quarters, collective metrics, and detailed box score when validated.
- Two known JSK player attribution differences remain documented in the database. External-only fixtures remain outside the dashboard.
 
## Verification
- `npm test`: JavaScript syntax check of the API and the frontend.
- Browser smoke test (headless Chromium, desktop and 390 px mobile) against a local mock of `/api/stats` with synthetic data: login (wrong and correct password), all five screens, every filter, no runtime errors, no NaN/undefined in the output, no horizontal overflow on mobile.
- A Vercel preview is deployed for each push to this branch. It returns 503 until the three environment variables above are set, and 502 while the Supabase project is paused.
- Still pending: a run of the preview against the live Supabase data.

## Profils de jeu · ACP et clusters (Team Hub)
- Calculés côté serveur par `/api/models?kind=team-dna` (voir `docs/models.md`) pour la saison et la phase choisies.
- Carte des matchs sur les deux premières composantes : les matchs de l'équipe en bleu, les autres en gris, et un cercle par équipe pour son profil moyen. Chaque axe indique sa variance expliquée et ses deux plus gros poids.
- Tableau des clusters : tendance, effectif, part des matchs de l'équipe. Tableau des poids PC1/PC2.
- Bandeau « séparation faible » quand la silhouette est sous 0,25. La couverture, les exclusions, la version et la date d'arrêt sont toujours affichées.

## Probabilité avant match
- **Scouting** : probabilité de victoire de « Mon équipe », à domicile et à l'extérieur, contre l'adversaire choisi, si le match se jouait après la dernière date de données. Les trois modèles (logistique, Net Rating, Elo) sont affichés côte à côte avec leurs résultats en validation. Avertissement si la logistique ne bat pas les références.
- **Coaching** : validation walk-forward (bons pronostics, Brier, log loss par modèle) et calibration de la logistique.
- Contrat et règles anti-fuite : `docs/models.md`.

## Protection du site

- En-têtes de sécurité sur toutes les pages (`vercel.json`) : politique de contenu, pas d'affichage dans un autre site, pas d'accès caméra, micro ou position. Tout nouveau service externe (script, police, API appelée par le navigateur) doit y être ajouté ; `npm run smoke` applique les mêmes en-têtes.
- Lectures publiques partagées en mémoire pendant 60 s (`api/_lib/memo.js`), en plus du cache du CDN. Le pro et l'administration lisent toujours la base.
- Nouvelle table : RLS et `revoke` explicites dans la migration, même si les droits par défaut sont désormais fermés.
