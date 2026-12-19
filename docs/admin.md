# Espace administrateur : fiches joueurs et équipes

Page privée `/admin.html` (mot de passe de l'espace pro). Elle enrichit les fiches affichées dans les onglets
**Joueurs** et **Équipes** ; elle ne modifie jamais les statistiques ni les identités.

## Données (Supabase, migration `20261219150000_profiles.sql`)
- `team_profiles` (clé `team_code`) : nom complet, nom arabe, ville, fondation, salle, couleurs, site, Wikipédia, logo, présentation, `sources`.
- `player_profiles` (clé `canonical_key` de `player_identity_links`) : nom, naissance, nationalité, taille, poids, poste, main, photo, présentation, `sources`.
- `profile_facts` : faits datés (transfert, international, palmarès, carrière, autre) avec **source obligatoire**.
- RLS activée sans politique ; seules les fonctions serveur (clé service) lisent et écrivent.

## Règles
- Toute information saisie doit avoir au moins une source (refus sinon).
- Images : seule une adresse `https://` est stockée, aucun fichier dans le dépôt. Une image n'est servie au public que si
  « droits vérifiés » est coché **et** qu'un crédit / une licence est indiqué. Sans cela, elle reste visible dans l'espace pro uniquement.
- Lecture : `GET /api/profiles` (même accès que `/api/stats`). Écriture : `POST /api/profiles`, espace pro uniquement,
  actions `team`, `player`, `fact`, `fact-delete`.
