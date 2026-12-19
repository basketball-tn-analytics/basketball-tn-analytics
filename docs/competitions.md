# Plusieurs ligues, pays et compétitions

La base accueille d'autres compétitions que la Pro A tunisienne : ligues nationales (Liban, Jordanie,
Syrie, Qatar…), compétitions continentales (BAL, Road to BAL, FIBA WASL) et régionales (championnat
arabe des clubs). Migration : `supabase/migrations/20261220090000_competitions.sql`.

## Modèle

| Table | Rôle |
|---|---|
| `countries` | Pays (code ISO 3166-1 alpha-3, nom FR / AR / EN). |
| `competitions` | Compétition : code, noms FR / AR / EN, nom court, portée (`national`, `continental`, `regional`), pays si nationale, région, organisateur, adresse officielle, `data_status` (`live` = données importées, `planned` = prévue). |
| `seasons.competition_code` | Chaque saison appartient à une compétition. |
| `teams.country_code` | Pays du club. |

Tout ce qui est rattaché à une saison (journées, matchs, box scores, calendrier, votes des fans)
suit sa compétition : aucune clé existante ne change.

## Conventions

- **Code de saison unique dans toute la base.** La Pro A garde `2026-2027` ; les autres compétitions
  préfixent : `LBN-D1-2026-2027`, `WASL-2026-2027`, `BAL-2027` (compétition sur une année civile).
  Format accepté par l'API : `AAAA-AAAA` ou `PREFIXE-…-AAAA[-AAAA]` (majuscules, chiffres, tirets).
- **Code de club unique dans toute la base.** Un club tunisien qui joue la BAL ou le championnat
  arabe garde son code (ses stats se cumulent par compétition, pas entre compétitions). Un club
  étranger reçoit un code libre de 2 à 6 lettres ; en cas de conflit, ajouter le pays (`RIY-LBN`).
- **Identités joueurs** : même `canonical_key` d'une compétition à l'autre pour le même joueur.
- Le dashboard propose seulement les compétitions qui ont des matchs ; les autres apparaissent
  « bientôt » (désactivées). Les sous-titres et cartes à partager prennent le nom court.

## Importer une autre compétition

1. Créer la saison : `insert into seasons(code, label, competition_code) values ('LBN-D1-2026-2027', 'Saison 2026-2027', 'LBN-D1');`
   puis ses journées (`rounds`) et les clubs manquants (`teams`, avec `country_code`).
2. Importer les feuilles avec `SEASON=LBN-D1-2026-2027 node pipeline/import-boxscore.mjs --dry-run`
   puis `--apply`. Le parseur lit les feuilles FIBA ; les correspondances nom de club → code
   devront être complétées pour les clubs étrangers.
3. Passer la compétition en `data_status = 'live'`.

## Sources à étudier (droits à vérifier avant tout import)

| Compétition | Organisateur | Où trouver les feuilles de match |
|---|---|---|
| BAL | NBA et FIBA | Centre de match bal.nba.com et fiba.basketball (FIBA LiveStats) |
| Road to BAL | FIBA Afrique | Pages d'événement fiba.basketball |
| FIBA WASL | FIBA Asie | Pages d'événement fiba.basketball (clubs du Liban, de Jordanie, de Syrie, du Qatar, du Golfe) |
| Championnat arabe des clubs | Confédération arabe | À trouver (pas de centre de match connu) |
| Ligues nationales (LBN, JOR, SYR, QAT) | Fédérations nationales | À trouver par pays |

Les compétitions FIBA publient des box scores au format FIBA, proche de celui des feuilles de la
Pro A. Un usage commercial (espace pro payant) demande de vérifier les conditions de chaque
organisateur, comme pour la FTBB.

## Limites actuelles

- `/api/stats` renvoie toutes les compétitions d'un coup ; quand une deuxième compétition aura
  beaucoup de matchs, filtrer côté serveur par compétition.
- Les modèles (`/api/models`) travaillent par saison, donc déjà par compétition.
