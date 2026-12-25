# Comptes de l'espace pro

Le mot de passe partagé reste l'accès **administrateur** du site (fiches, calendrier, validation,
comptes). Les clubs, recruteurs, médias et la fédération ont leurs **propres comptes** : e-mail et
mot de passe, rattachés à une organisation abonnée. Migration : `supabase/migrations/20261220110000_accounts.sql`.

## Modèle

| Table | Contenu |
|---|---|
| `organizations` | Nom, type (`club`, `recruteur`, `media`, `federation`), club suivi, formule, nombre de comptes, début, fin (vide = sans fin), actif, notes privées. |
| `memberships` | Membre (utilisateur Supabase Auth) d'une organisation, avec son rôle (`responsable`, `entraineur`, `analyste`, `dirigeant`). |

## Formules

| Formule | Comptes par défaut | Accès |
|---|---|---|
| Essentiel | 3 | Stats, scouting, impact collectif, sans pub |
| Performance | 8 | Essentiel + coaching (facteurs de victoire) et probabilités avant match |
| Recruteur | 1 | Comme Essentiel |
| Médias | 5 | Comme Performance |
| Pilote | 5 | Comme Performance, gratuit pendant le pilote |

Les prix ne sont pas dans le code : ils se fixent pendant le pilote (voir le plan).

## Contrôle d'accès (côté serveur)

- `Authorization: Basic …` (mot de passe du dashboard) : niveau `pro`, administrateur.
- `Authorization: Bearer <jeton Supabase Auth>` : niveau `club`. Le serveur vérifie le jeton auprès de
  Supabase Auth puis l'abonnement (organisation active, dans ses dates). Vérification mise en cache 60 s.
- Sans en-tête : niveau `public` si `PUBLIC_ACCESS=1`.
- Un compte `club` lit les données pro, mais **n'écrit jamais** : fiches, calendrier, validation et
  comptes restent réservés à l'administrateur. Les modèles `prediction` et `win-factors` répondent 403
  à une formule sans Performance.
- Le navigateur garde seulement le jeton de renouvellement (localStorage `btn-session`) ; le jeton
  d'accès reste en mémoire et se renouvelle avant expiration. La clé service ne quitte jamais le serveur.
- Mots de passe pro et administration, code testeur : 10 essais ratés par adresse IP et par quart d'heure ;
  connexion des comptes clubs : 10 tentatives. Au-delà, réponse 429, même avec le bon mot de passe. Compteur
  partagé dans Supabase (`auth_attempts`, migration `20261222090000_security.sql`), en mémoire si la base ne
  répond pas (`api/_lib/limiter.js`).

## Utilisation

1. Ouvrir `/comptes.html` (depuis `/administration.html`) avec le mot de passe administrateur.
2. Créer l'organisation (formule, dates), puis ajouter les membres avec un mot de passe provisoire.
3. Transmettre le mot de passe en privé ; le membre se connecte sur la page d'accueil (e-mail + mot
   de passe) et le change dans « Mon compte » (clic sur le nom de l'organisation).

## Réglages Supabase recommandés

- Authentication → Sign In / Providers → Email : laisser activé ; **désactiver les inscriptions
  publiques** (« Allow new users to sign up ») : les comptes sont créés par l'administrateur.
- Plus tard, avec le nom de domaine : configurer l'e-mail (SMTP) pour la réinitialisation du mot de
  passe par lien.

## Publicité et mesure d'audience (espace public)

Rien ne s'affiche tant que les variables ne sont pas définies sur Vercel :

| Variable | Rôle |
|---|---|
| `AD_CLIENT` | Identifiant AdSense `ca-pub-…` (active aussi `/ads.txt`) |
| `AD_SLOT_TOP`, `AD_SLOT_FEED`, `AD_SLOT_STANDINGS` | Identifiants des blocs d'annonces : haut de page, tableau des scores (après la 4e carte), sous le classement |
| `CONTACT_EMAIL` | Adresse affichée sur `/confidentialite.html` |
| `SITE_EDITOR` | Nom de l’éditeur (personne ou association) affiché sur `/confidentialite.html` ; la ligne est absente si la variable est vide |
| `WEB_ANALYTICS=1` | Charge Vercel Web Analytics (sans cookie ; à activer aussi dans le projet Vercel) |

**Liens courts des réseaux** (`redirects` dans `vercel.json`) : `/ig`, `/fb` et `/tt` ouvrent l'accueil, `/pronos` et `/fans` ouvrent
l'Espace fans. Chaque arrivée est comptée dans Vercel sous `/via/instagram`, `/via/facebook`, `/via/tiktok`, `/via/pronos` ou `/via/fans`,
en plus de l'écran affiché.

**Avant d'activer la publicité** : la politique de sécurité du contenu (`Content-Security-Policy` dans `vercel.json`)
n'autorise que les scripts du site. Il faut y ajouter les adresses de la régie, sinon les annonces restent vides.

Règles appliquées par le code : pubs seulement pour un visiteur non connecté, 3 au plus par page,
jamais dans un tableau ni sur un écran verrouillé, mention « Publicité » en FR / AR / EN. Le
consentement des visiteurs européens passe par le message certifié de Google (« Confidentialité et
messages » dans AdSense) ; exclure les catégories « jeux d'argent et paris » dans AdSense.
