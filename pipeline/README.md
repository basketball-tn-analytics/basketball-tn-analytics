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

## Data quality
- Keep source-level audit trail and raw data private.
- DNP/NPJ is not a zero-minute performance; absent statistics remain null.
- Official efficiency is null when absent from the report.
- Only validated matches are used by analytical views.
- Different spellings of names must be reviewed before season player aggregations.
