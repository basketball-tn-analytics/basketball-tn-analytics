# Data quality and reconciliation

## Sources
- Primary: original FIBA box scores supplied by the federation, stored privately in Google Drive.
- Secondary: Tunisia Basket (https://tunisiabasket.com/), used to cross-check fixture scores and player names and identify missing fixtures.

## Database contract
- `matches.verified`: full box score validated; false does not necessarily mean the final score is unknown.
- `sources.status`: source processing status; review records must not be counted as complete box scores.
- `external_match_results`: independently observed scores, kept separate from primary records.
- `external_score_audit`: comparison with primary fixtures (agree, conflict, external_only). Match using season, round and team pair; account for reversed team order. Do not silently replace original scores.
- `player_identity_links`: non-destructive canonical mappings of raw player identities. Use canonical_key when available and retain the original ID otherwise. Never group solely by jersey number. Check for two aliases representing the same player in a match before aggregating.

## Publication rules
- Results from external-only fixtures are provisional until corroborated.
- Include coverage and source provenance in every aggregate. Missing statistics are null, not zero.
- Player season leaderboards are incomplete until identity reconciliation and detailed box score recovery are completed.
- Do not copy private source PDFs, credentials, raw rows or bulk website data into this public repository.

## Next steps
- Review remaining scanned box scores and conflicting records.
- Extend identity reconciliation to all teams, including transfers and jersey changes. Tool: `pipeline/reconcile-players.mjs` (propositions → relecture humaine → liens), voir `pipeline/README.md`.
- Implement a source-aware results screen and quality dashboard.

## Phases (`rounds.phase`)
- Le code brut de `rounds.phase` reste la valeur de référence : filtres, URL partagée et API l'utilisent tel quel.
- Seul l'affichage est traduit, par `public/phases.js`. Normalisation : minuscules, accents retirés, espaces et tirets remplacés par `_`.
- Codes réels relevés le 2026-11-30 : 2026-2027 = `aller`, `retour` ; 2025-2026 = `regular`, `playoffs`, `semifinals`, `third_place`.
- Correspondances : `aller` → Phase aller ; `retour` → Phase retour ; `third_place` → Match(s) pour la 3e place ; `regular` / `regular_season` / `saison_reguliere` → Saison régulière ; `first_phase` / `phase_1` → 1re phase ; `second_phase` / `phase_2` → 2e phase ; `playoffs` / `playoff` / `play_off(s)` → Play-offs ; `super_playoffs` → Super play-offs ; `quarter(_)finals` → Quarts de finale ; `semi(_)finals` → Demi-finales ; `final(s)` → Finale ; `playout(s)` / `play_out` → Play-out ; `playdown` / `play_down` → Play-down ; `relegation` → Maintien / relégation.
- Code inconnu : affiché tel quel, rangé après les phases connues. Phase vide : « Phase non renseignée ». Aucune règle de compétition FTBB n'est déduite de ces libellés.
- Pour ajouter un code réel, compléter `PHASES` dans `public/phases.js` et le test de `tests/unit.mjs`.
