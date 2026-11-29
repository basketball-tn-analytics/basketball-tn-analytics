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
- Extend identity reconciliation to all teams, including transfers and jersey changes.
- Implement a source-aware results screen and quality dashboard.
