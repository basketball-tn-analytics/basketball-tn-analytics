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
# 1. Propositions (CSV privé, ignoré par git). Source : DATABASE_URL, ou --input export.json au format de /api/stats.
node pipeline/reconcile-players.mjs report --out propositions.csv [--season 2026-2027] [--threshold 0.82] [--cross-team]
# 2. Relire le CSV et mettre « oui » dans la colonne decision des paires correctes.
# 3. Contrôle à blanc, puis écriture dans player_identity_links.
node pipeline/reconcile-players.mjs apply --from propositions.csv --source-url '<modèle avec {source_id}>' --conflicts conflits.csv --sql liens.sql.local
node pipeline/reconcile-players.mjs apply --from propositions.csv --source-url '<modèle avec {source_id}>' --write
```

- Normalisation (`pipeline/identity.mjs`) : accents, casse, ordre NOM Prénom / Prénom NOM, particules collées (Ben Ali = Benali), préfixes de prénom collés (Medamine = Mohamed Amine), graphie compacte sans espace dans tous les ordres, initiales, variantes de translittération. Toutes les orthographes d'une identité sont comparées.
- Un patronyme seul ne suffit jamais (score plafonné à 0,6).
- Le seuil 0,82 est un filet de relecture, pas un seuil de fusion : rien n'est accepté automatiquement.
- Ordre du CSV : sans blocage, même équipe, graphie compacte identique, même maillot, score.
- Contrôles transitifs : une paire est étendue à tous les membres des clés existantes. Elle est bloquée si le groupe contient deux joueurs d'un même match, deux clés existantes distinctes ou deux clubs.
- Pas de rapprochement entre clubs tant que l'identité globale n'est pas définie (`player_id` est la clé primaire de `player_identity_links`). `--cross-team` les liste pour information, `apply` les refuse.
- Schéma écrit : `player_id, canonical_key, canonical_name, team_code, jersey, source_url` (`checked_at` par défaut). `jersey` = maillot le plus fréquent du `player_id`. `source_url` vient de `player_stats.source_id` via `--source-url`, à aligner sur la convention des liens existants. Un maillot ou une source manquants bloquent le groupe : aucune valeur n'est inventée.
- Les liens existants ne sont jamais modifiés. Dans la transaction, l'insertion échoue si un `player_id` a été lié entre-temps, et un contrôle final annule tout si une clé regroupe deux joueurs d'un même match.

## Data quality
- Keep source-level audit trail and raw data private.
- DNP/NPJ is not a zero-minute performance; absent statistics remain null.
- Official efficiency is null when absent from the report.
- Only validated matches are used by analytical views.
- Different spellings of names must be reviewed before season player aggregations.
