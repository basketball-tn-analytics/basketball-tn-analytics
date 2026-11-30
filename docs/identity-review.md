# Validation des rapprochements joueurs

Page privée /validation.html, accessible depuis le menu « Validation joueurs ». Connexion par le mot de passe habituel. Le navigateur conserve les décisions uniquement en mémoire; exporter le CSV après simulation et le conserver en privé. Réimport possible pour reprendre une revue du même état des données (révision SHA-256). Reconnexion nécessaire après actualisation. Aucun nom réel ni CSV ne doit être publié sur GitHub.

API /api/identity-review : GET retourne les candidats, leurs preuves, les conflits et une révision. POST accepte uniquement la révision et les décisions yes/no par identifiant de paire. Le serveur recalcule les candidats à partir de Supabase, refuse les propositions périmées, inconnues ou bloquées, simule les groupes avec le moteur pipeline/identity.mjs, contrôle les sources validées et les collisions, ainsi que les refus contredits par une chaîne de rapprochements. Aucun INSERT, UPDATE, DELETE ni RPC d'écriture. Les deux méthodes exigent le mot de passe du dashboard. Cache privé désactivé.

Le lot prioritaire = confiance haute, graphie compacte, maillot commun, sans blocage. Ce n'est pas une validation. Vérifier les documents et les identités, puis accepter ou refuser chaque paire. Export CSV compatible avec pipeline/reconcile-players.mjs apply à blanc. Toute application réelle reste une opération séparée, après accord explicite et nouvelle simulation sur les données courantes. Les conflits inter-clubs ne sont jamais applicables. Une collision de maillots dans deux matchs distincts le même jour n'est pas une règle de fusion automatique.

La révision porte sur les entrées complètes; tout changement invalide un CSV précédent pour éviter une reprise silencieuse de décisions obsolètes. Les refus restent dans le CSV privé. Pas de stockage permanent de décisions ni de bouton d'écriture dans cette V1.

## Corrections de liens existants
Deux actions sur les liens déjà en base, proposées sur les cartes concernées et dans le panneau « Liens existants à vérifier » :
- **Retirer le lien** d'une identité rattachée par erreur à la fiche d'un autre joueur. L'identité redevient non rapprochée ; elle peut être rattachée à la bonne fiche dans la même simulation (la paire bloquée par l'ancien lien devient acceptable).
- **Fusionner les deux fiches** quand un même joueur est réparti sur deux clés existantes de la même équipe. Refusée si les deux groupes ont un match commun. La clé gardée est celle du groupe qui a le plus de matchs.

Le panneau « Liens existants à vérifier » liste les groupes en base qui contiennent deux lignes d'un même match, ou une identité dont le nom n'a aucun rapport avec le nom de la fiche (similarité < 0,6). Ces incohérences préexistantes ne bloquent pas les autres décisions : le contrôle « même match » ne porte que sur les groupes créés ou modifiés.

Le CSV exporté contient une colonne `action` (`retirer`, `fusionner`, vide pour une paire). `pipeline/reconcile-players.mjs apply` applique, dans une seule transaction : les corrections conditionnées à l'état lu (sinon `lien_modifie_entre_temps` / `groupe_modifie_entre_temps`, rien n'est écrit), les nouveaux liens, puis les contrôles de provenance et de même match. Les lignes supprimées ou modifiées sont recopiées en commentaire dans le SQL pour pouvoir les restaurer. Aucune écriture sans accord explicite du responsable.
