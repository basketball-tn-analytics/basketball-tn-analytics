# Dashboard MVP
Four screens based on the provided sketches: Leaderboard, Player Stats, Team Stats, Game Analysis. Default season 2026-2027 and team JSK.
 
## Preview
Static responsive frontend (vanilla JavaScript and CSS), Vercel serverless read-only API backed by Supabase REST. No third-party UI dependencies. No raw PDFs, credentials or database export in the repository.
 
Configure the following server-only environment variables in the dedicated preview project:
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- DASHBOARD_PASSWORD (strong random password; never reuse another password)
 
Do not use NEXT_PUBLIC_ prefixes or commit secrets. The API refuses access unless all three variables are configured and the supplied password matches. Use HTTPS and Vercel deployment protection in addition to the password gate. Before a public launch, replace the shared password with individual authentication and add rate limiting and least-privilege database credentials. This preview is not a production security configuration.
 
## Analytical definitions
- Averages over played games, not roster appearances. DNP excluded from averages.
- FG%, 3P%, FT%, eFG% and TS% computed from cumulative attempts, not an average of per-game percentages.
- Radar index 100 = average of selected reference population, capped at 250 for display; missing values are not silently treated as zero. Turnovers shown as volume, not a positive performance indicator.
- Leaderboard default minimum three games; shooting percentage minimum five attempts. Filters: season, phase, team; competition fixed to Pro A Tunisia in MVP.
- Team aggregates use the available team rows; player aggregates use verified box scores only. Canonical player mappings are used when available; unresolved players are flagged on leaderboard. League-wide ranks remain provisional.
- Game page shows quarters, collective metrics, and detailed box score when validated.
- Two known JSK player attribution differences remain documented in the database. External-only fixtures remain outside the dashboard.
 
## Verification
JavaScript syntax checked; all four views and player comparison rendered in a simulated DOM with a two-match JSK sample from Supabase. End-to-end browser, deployment and live REST integration testing remain pending. No deployment has been created.
