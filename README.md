# HoopSalla

Plateforme de statistiques du basket arabe, en commençant par la Tunisie (dépôt `basketball-tn-analytics`). Adresse publique : https://hoopsalla.xyz. En cas de changement de domaine, mettre à jour `public/index.html` (canonical, og:url, og:image) et `SITE` dans `public/share.js`. Même chose pour l'adresse du logo USM (`public/clubs/usm-basket.png`), enregistrée dans `team_profiles.logo_url`.

Plateforme d’analyse statistique du championnat tunisien de basketball (Pro A).

## Architecture
- **Base de données** : PostgreSQL hébergé sur Supabase (accès privé).
- **Pipeline** : scripts Node.js (`pipeline/`) qui analysent le texte des feuilles de match FIBA et l’importent via `psql`. Voir [pipeline/README.md](pipeline/README.md).
- **Dashboard** : front statique en JavaScript natif et CSS (`public/`), sans framework ni dépendance tierce, plus une fonction serverless Vercel en lecture seule (`api/stats.js`) protégée par mot de passe. Voir [docs/dashboard-mvp.md](docs/dashboard-mvp.md).

## Développement
- Node.js 22 ou plus.
- `npm test` vérifie la syntaxe de l’API, du front et du test de non-régression.
- `npm run smoke` lance le test de non-régression : serveur local avec une API simulée (données synthétiques), navigateur headless sur bureau et mobile, tous les onglets et filtres, aucune erreur JS, aucune valeur invalide, pas de débordement horizontal. Nécessite `playwright` et Chromium (`npm i -D playwright && npx playwright install chromium`).
- Variables serveur nécessaires au dashboard (à définir dans Vercel, jamais dans le dépôt) : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DASHBOARD_PASSWORD` (espace pro), `ADMIN_PASSWORD` (administration du site, `/administration.html` ; tant qu'il n'est pas défini, l'administration accepte encore `DASHBOARD_PASSWORD`, mais seulement par sa propre entrée), et en option `PUBLIC_ACCESS=1` pour ouvrir l'espace public (voir `docs/dashboard-mvp.md`).

## Données
Règles de qualité et de publication : [docs/data-quality.md](docs/data-quality.md). Aucun secret, PDF source ni export brut ne doit être commité.
