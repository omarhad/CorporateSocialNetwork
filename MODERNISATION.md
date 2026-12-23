# Du projet étudiant au pilote d’entreprise

## Architecture proposée

Conserver le monolithe modulaire NestJS, React TypeScript et PostgreSQL de CorporateSocialNetwork (base 659b227). Les modules identité, profils, publications, commentaires et réactions partagent PrismaModule. Les contrôleurs valident les entrées, les services vérifient les droits sur les ressources et les requêtes sélectionnent les champs nécessaires à chaque réponse.

Pour un premier pilote, proposer une instance, une base et un stockage privés par entreprise. Valider le coût d’exploitation et les contraintes d’hébergement avec le premier client. Le schéma actuel ne sépare pas les organisations.

## Référence fonctionnelle

La [V1 Enterprise-network](https://github.com/omarhad/Enterprise-network/tree/d76d95f) utilise Express et MongoDB. Comparaison des sources uniquement. Aucun transfert de comptes ou de médias effectué.

| Parcours | Situation actuelle | Critère de reprise |
| --- | --- | --- |
| Accès | Connexion et fil reliés, inscription libre | Seuls les collaborateurs invités ou fédérés entrent. Un départ coupe immédiatement les accès. |
| Publications | Lecture sur l’accueil, écriture testée par API | Créer, modifier, prévisualiser et supprimer depuis le navigateur. Vérifier les droits auteur et modérateur. |
| Commentaires et réactions | API testée sur deux comptes | Afficher les réponses, réagir, annuler et gérer les erreurs côté interface. |
| Annuaire et profil | Écrans React vides, liens masqués | Reprendre les listes de membres et les photos de profil. Définir les champs visibles entre collègues. |
| Médias | Stockage disque local | Limiter tailles et formats, contrôler le contenu, autoriser chaque téléchargement et traiter les fichiers orphelins. |

## Ordre de livraison proposé

1. **Avant toute exposition réseau** — révoquer les anciens accès des deux dépôts, vérifier les comptes administrateurs et les journaux disponibles. Examiner les six médias suivis dans Git. Faire approuver séparément toute réécriture d’historique.
2. **Identité et confidentialité** — fermer l’inscription libre, intégrer le fournisseur d’identité du pilote via OIDC, traiter la révocation des sessions, limiter les tentatives et les origines CORS. Séparer lecture du profil personnel et annuaire. Tester utilisateur désactivé, visiteur, membre et modérateur.
3. **Fiabilité** — aligner Prisma CLI et client, auditer les dépendances, mettre à niveau NestJS puis remplacer Create React App par étapes. Unifier les verrous et automatiser les tests en CI sur PostgreSQL vierge. Rendre atomique la suppression des publications avec images et définir le sort des commentaires avant suppression.
4. **Pilote métier** — choisir avec un client une équipe et un usage récurrent, par exemple les annonces internes et leurs discussions. Mesurer la lecture, les réponses et le retour des utilisateurs. Tester les parcours au clavier, sur mobile et dans un navigateur réel.
5. **Exploitation** — paginer le fil et mesurer la latence sous la charge convenue. Tester une restauration complète, le retour arrière et la gestion d’incident. Documenter les droits, la conservation, les sous-traitants, les engagements de support et le traitement des demandes de suppression avec le client.

## Limites des preuves

Les huit migrations ont été rejouées sur PostgreSQL 17 vide. Une migration de données MongoDB ou une mise à niveau sur données existantes demande un essai distinct. Les tests HTTP isolent certaines règles avec Prisma simulé. Le parcours à deux comptes utilise PostgreSQL réel. Les tests React simulent les services. Aucun audit externe, test de charge ou contrôle de conformité réalisé.
