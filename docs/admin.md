# Espace administrateur : fiches joueurs et équipes

Page privée `/admin.html`, dans l'administration du site (`/administration.html`, mot de passe administrateur `ADMIN_PASSWORD`, distinct de l'espace pro). Elle enrichit les fiches affichées dans les onglets
**Joueurs** et **Équipes** ; elle ne modifie jamais les statistiques ni les identités.

## Données (Supabase, migration `20261219150000_profiles.sql`)
- `team_profiles` (clé `team_code`) : nom complet, nom arabe, ville, fondation, salle, couleurs, site, Wikipédia, logo, présentation, `sources`.
- `player_profiles` (clé `canonical_key` de `player_identity_links`) : nom, naissance, nationalité, taille, poids, poste, main, photo, présentation, `sources`.
- `profile_facts` : faits datés (transfert, international, palmarès, carrière, autre) avec **source obligatoire**.
- RLS activée sans politique ; seules les fonctions serveur (clé service) lisent et écrivent.

## Règles
- Toute information saisie doit avoir au moins une source (refus sinon).
- Images : une adresse `https://`, ou un fichier envoyé depuis l'admin (PNG, JPEG ou WebP, 2 Mo max, signature vérifiée côté serveur ; pas de SVG) stocké dans le bucket Supabase public `profile-images` (migration `20261219180000_profile_images.sql`, écriture par la clé service uniquement). Aucun fichier dans le dépôt. Une image n'est servie au public que si
  « droits vérifiés » est coché **et** qu'un crédit / une licence est indiqué. Sans cela, elle reste visible dans l'espace pro uniquement.
- Lecture : `GET /api/profiles` (même accès que `/api/stats`). Écriture : `POST /api/profiles`, espace pro uniquement,
  actions `team`, `player`, `fact`, `fact-delete`, `image` (renvoie l'adresse publique ; la fiche s'enregistre ensuite avec crédit et droits).
