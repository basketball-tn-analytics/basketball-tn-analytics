# Pipeline FIBA

## Current workflow
1. Enumerate the Google Drive season folders and register each PDF in the private Supabase `sources` table.
2. Extract original PDF text and store it as `raw_payload.text`. For image-only files, flag `review`; never guess unreadable data.
3. Use `fiba-parser-v3.mjs` (English/French, multiline player names, optional efficiency). Earlier versions are kept for history.
4. Validate points, shooting totals, quarter scores and playing time. Unknown layouts and inconsistent reports stay in review.
5. Import each match transactionally, preserving original source names. No fuzzy identity merges are applied automatically.

## Run against the already-created Supabase database
Requirements: Node.js and PostgreSQL client `psql`. Supply `DATABASE_URL` securely using your environment. Do not put credentials in GitHub.

```bash
node pipeline/import-boxscore.mjs --dry-run
node pipeline/import-boxscore.mjs --apply
```

The CLI processes the 2026-2027 season only, skips validated files, rejects duplicate fixtures and never imports blank text. It requires existing schema and staged PDF text. Automated Drive retrieval, OCR, identity reconciliation and application deployment are separate work items. The CLI itself requires an integration test in the target environment before unattended execution.

## Rapprochement des noms de joueurs
L'import crée un `player_id` par orthographe et par équipe (`player_aliases`). Une même personne peut donc avoir plusieurs identités (« TRABELSI Hedi », « Hedi Trabelsy »). Le rapprochement se fait en trois étapes, avec une relecture humaine obligatoire :

```bash
# 1. Propositions (CSV privé, ignoré par git), ou export CSV de la page /validation.html.
#    Source : DATABASE_URL, ou --input export.json (matches, sources, playerStats, links).
node pipeline/reconcile-players.mjs report --out propositions.csv [--season 2026-2027] [--threshold 0.82] [--cross-team]
# 2. Relire le CSV : « oui » ou « non » dans la colonne decision (les refus sont contrôlés).
# 3. Contrôle à blanc, puis écriture dans player_identity_links.
node pipeline/reconcile-players.mjs apply --from propositions.csv --conflicts conflits.csv --sql liens.sql.local
node pipeline/reconcile-players.mjs apply --from propositions.csv --write --journal journal-prive.json
```

- Normalisation (`pipeline/identity.mjs`) : accents, casse, ordre NOM Prénom / Prénom NOM, particules collées (Ben Ali = Benali), préfixes de prénom collés (Medamine = Mohamed Amine ; MED n'est découpé que devant un second prénom connu, « Meddeb » reste un patronyme), graphie compacte sans espace dans tous les ordres, calculée aussi sur les mots bruts avant synonymes, initiales, variantes de translittération. Toutes les orthographes d'une identité sont comparées.
- Noms collés autour d'un prénom connu (« OMARKEDA » face à « Omar Kada », exemple fictif) : découpés en repli quand le patronyme a une faute, score plafonné à 0,9 (à relire). « MOHAMADOU » / « MOUHAMADOU » / « MAMADOU » sont des prénoms entiers, jamais découpés en « MOHAMED » + « OU… ».
- Initiales : une initiale incompatible (A. / B.) annule la correspondance ; une initiale compatible (A. / Alexandre) est plafonnée à 0,88, jamais « haute ».
- Un patronyme seul ne suffit jamais (score plafonné à 0,6), même identique. Un mot unique collé d'au moins 8 lettres identique à un nom complet (« ALEXANDREDUPONT ») vaut 0,9 (« nom complet collé », à relire).
- Un score de 1 signifie « même graphie normalisée », pas une probabilité d'identité. Exception prudente : un mot unique d'au moins 8 lettres très proche (≥ 0,9) d'un nom complet collé est proposé comme « graphie compacte proche », à relire.
- `--season` limite les propositions à la saison ; les contrôles utilisent tout l'historique des groupes.
- Même équipe, même maillot, aucun match commun mais noms différents (surnom, prénom abrégé, OCR) : proposés en dernier, confiance « maillot », jamais acceptés sans relecture (page Validation, filtre « Même maillot, noms différents »).
- Le seuil 0,82 est un filet de relecture, pas un seuil de fusion : rien n'est accepté automatiquement.
- Ordre du CSV : sans blocage, même équipe, graphie compacte identique, même maillot, score.
- Contrôles transitifs : une paire est étendue à tous les membres des clés existantes. Elle est bloquée si le groupe contient deux joueurs d'un même match, deux clés existantes distinctes ou deux clubs.
- Pas de rapprochement entre clubs tant que l'identité globale n'est pas définie (`player_id` est la clé primaire de `player_identity_links`). `--cross-team` les liste pour information, `apply` les refuse.
- Schéma écrit : `player_id, canonical_key, canonical_name, team_code, jersey, source_url` (`checked_at` par défaut). `jersey` = maillot le plus fréquent du `player_id`. `source_url` = `https://drive.google.com/file/d/{source_id}/view` par défaut (modifiable avec `--source-url`, qui doit contenir `{source_id}`). La source retenue est la plus récente (date `played_on`) où le joueur porte le maillot retenu, parmi les sources `validated` du même match. La transaction revérifie ce lien `player_stats` ↔ `sources` avant `commit`. Un maillot ou une source manquants bloquent le groupe : aucune valeur n'est inventée.
- `apply` applique exactement la même évaluation que la simulation de la page (`evaluateReview`) : mêmes candidats, refus contredits par une chaîne, corrections, provenance, même match. Chaque ligne du CSV doit porter la `revision` des données actuelles (calcul partagé `api/_lib/revision.js`) ; sinon rien n'est appliqué.
- Corrections de liens existants : colonne `action` du CSV, `retirer` (id_a) ou `fusionner` (id_a, id_b ; même équipe, aucun match commun). Elles passent avant les paires. Sans action, les liens existants ne sont jamais modifiés.
- Transaction : verrou de `player_identity_links`, puis contrôle de l'état complet de chaque groupe touché (source, cible, groupes qui reçoivent un lien) contre l'instantané relu ; toute différence annule tout (`groupe_modifie_entre_temps`). Puis corrections, insertions (la clé primaire refuse un lien apparu entre-temps), provenance et même match sur les groupes touchés.
- `--write` exige `--journal` : nouveau fichier privé (jamais écrasé, droits 0600) écrit avant l'écriture, avec l'état avant, le SQL appliqué et un SQL de restauration. `checked_at` est obligatoire sur chaque lien touché (un export `--input` sans `checked_at` est refusé). En lecture base, les données sont relues juste avant l'écriture : une révision différente annule tout.
- Restauration : reconstruite à partir de l'état avant, pas en inversant les opérations (correct aussi pour fusion puis retrait, ou deux fusions enchaînées). Elle vérifie d'abord que la base est dans l'état laissé par l'application (colonnes `player_id`, `team_code`, `canonical_key`, `canonical_name`, `jersey`, `source_url` ; `checked_at` n'est pas contrôlé) ; sinon elle s'arrête (`etat_different_de_l_application`) au lieu d'écraser un changement ultérieur.
- Limite : la révision n'est pas un verrou global. Le verrou porte sur `player_identity_links` ; les changements de `matches`, `player_stats` ou `sources` entre la relecture et la transaction ne sont couverts que par les contrôles de provenance et de même match sur les groupes touchés.

## Data quality
- Keep source-level audit trail and raw data private.
- DNP/NPJ is not a zero-minute performance; absent statistics remain null.
- Official efficiency is null when absent from the report.
- Only validated matches are used by analytical views.
- Different spellings of names must be reviewed before season player aggregations.
