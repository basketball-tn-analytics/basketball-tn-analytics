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
node pipeline/reconcile-players.mjs report --out propositions.csv [--season 2026-2027]
# 2. Relire le CSV et mettre « oui » dans la colonne decision des paires correctes.
# 3. Contrôle à blanc, puis écriture dans player_identity_links.
node pipeline/reconcile-players.mjs apply --from propositions.csv [--singletons] [--sql liens.sql.local]
node pipeline/reconcile-players.mjs apply --from propositions.csv --write
```

- Normalisation (`pipeline/identity.mjs`) : accents, casse, ordre NOM Prénom / Prénom NOM, particules collées (Ben Ali = Benali, El Amri = Elamri), initiales (H. Trabelsi), variantes de translittération (Med, Mohammed → Mohamed ; Yousef → Youssef…).
- Règle dure : deux identités présentes dans un même match ne sont jamais proposées ni regroupées.
- Le maillot n'est qu'un indice (+0,03), jamais une preuve.
- Seuil 0,82 dans une même équipe ; 0,95 entre équipes, signalé « transfert possible ».
- `apply` refuse un groupe dont deux membres ont joué le même match, et n'écrase jamais un lien existant.
- Nom affiché : l'orthographe la plus fréquente du groupe. Clé : tokens triés (`hedi-trabelsi`), avec suffixe -2, -3 pour des homonymes non regroupés.
- `--singletons` lie aussi les identités restées seules, pour les marquer comme relues (plus d'astérisque dans le dashboard).

## Data quality
- Keep source-level audit trail and raw data private.
- DNP/NPJ is not a zero-minute performance; absent statistics remain null.
- Official efficiency is null when absent from the report.
- Only validated matches are used by analytical views.
- Different spellings of names must be reviewed before season player aggregations.
