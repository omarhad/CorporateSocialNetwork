# Sécurité et conditions de publication

Ce dépôt est un portfolio fonctionnant en local. Publier le code ne signifie pas exposer le service à Internet.

## Secrets historiques

Les fichiers de configuration contenant des valeurs de connexion ont été suivis dans des commits historiques. Ils ne sont plus suivis à la tête de la branche, mais supprimer un fichier dans un commit ultérieur ne révoque pas les secrets anciens. Ne réutiliser aucune de ces valeurs.

Avant toute exposition réseau : révoquer ou renouveler les identifiants PostgreSQL et la clé de signature JWT historiques auprès de leurs systèmes d'origine ; vérifier les autres services concernés, invalider les anciens jetons, puis générer des secrets uniques pour l'environnement de déploiement. Ne jamais les stocker dans Git, ni les mettre dans les variables du frontend. Ne pas réécrire l'historique public sans coordination distincte.

## Validation avant fusion

Le workflow Validation installe les dépendances depuis les verrous du backend (Yarn) et du frontend (npm), compile les deux applications, exécute les tests et applique toutes les migrations sur une instance PostgreSQL jetable propre au runner. Les valeurs d'accès du workflow sont exclusivement des données de test locales au runner, jamais des identifiants de déploiement.

La recette doit couvrir les droits d'accès, la suppression atomique, les erreurs de saisie, la pagination et reconnexion, les trois espaces, les médias et les écrans mobiles. Les tests de démonstration ne constituent pas un audit de cybersécurité ni une certification de production.

La base de démonstration et le serveur local doivent rester accessibles seulement sur la boucle locale. Le déploiement réel exige également une configuration dédiée, une limitation des ressources et un contrôle des données effectivement exposées, ainsi qu'une validation de charge et des dépendances.
## Résultat de la revue technique locale (23 décembre 2026)

- API : validation stricte, réponses 400/404, suppression transactionnelle, données du profil limitées selon l'identité, tentative de connexion plafonnée et invitation requise en production.
- Médias : contrôle du contenu, de la taille et de la durée, décodage FFmpeg obligatoire. Le binaire de développement est verrouillé ; la production doit explicitement utiliser une version système maintenue via FFMPEG_PATH.
- Pagination des publications et index PostgreSQL ; le flux SSE partage un seul instantané borné par processus. Une architecture multi-instance et des historiques de commentaires volumineux nécessiteront une validation de charge et, si nécessaire, un bus d'événements.
- Tests backend : 15 unitaires, 28 HTTP (23 avec Prisma simulé et 5 sur vraie base, dont droits et persistance de la photo de profil) ; les 12 migrations passent sur PostgreSQL vierge, et 27 contrôles d'intégration supplémentaires sur serveur et base isolés passent (dont fichiers photo et vidéo réels).
- Audit Yarn runtime du backend après les mises à niveau : 3 alertes modérées, aucune élevée ou critique. Deux modérées concernent file-type et une concerne NestJS ; la migration de version majeure reste à évaluer.
- Frontend : Axios mis à jour sans alerte résiduelle dans l'audit réalisé ; React Router v6 reste concerné par 4 avis corrigés en v7. Les 28 occurrences critiques restantes de l'audit frontend proviennent de la chaîne de compilation react-scripts. Leur présence impose une modernisation et une nouvelle recette avant exposition publique ; un build réussi ne les élimine pas.
- La rotation des valeurs historiques doit encore être confirmée. Ne jamais utiliser un ancien fichier .env pour déployer le service.

## Correction des inscriptions et prévention des secrets historiques

Le scanner Gitleaks a retrouvé un ancien PAT GitHub dans l'historique Git. Le badge CI hérité comportant un paramètre token a été supprimé du README backend. Ne pas réutiliser les valeurs de configuration historiques ni afficher de secret. Le propriétaire doit révoquer ou renouveler les anciens identifiants dans leurs systèmes d'origine ; aucune rotation externe ou réécriture Git n'a été effectuée dans cette recette. Le lancement applicatif doit recevoir des paramètres explicites neufs, notamment DATABASE_URL et JWT_SECRET, indépendamment de Prisma.

En production, le jeton d'invitation global réutilisable est remplacé par une invitation unique liée à une adresse canonique, valable 24h, aléatoire et hachée en base. Le script backend/scripts/issue-invite.cjs exige l'URL de base explicite et confirmation de l'adresse ; le code produit doit rester privé. La consommation et la création utilisateur sont atomiques. Deux usages simultanés ne peuvent pas créer deux comptes. Un index unique sur LOWER(email) protège des doublons d'adresse avec casse différente. Si une ancienne base contient déjà des collisions, la migration échoue sans fusion ni effacement automatique : résoudre les doublons avec le propriétaire de la base.

Le contrôle invite vérifie l'email correspondant, pas une preuve indépendante d'appartenance (SSO/validation entreprise restent à définir si produit déployé). En local, l'inscription fictive reste disponible pour la démo ; les limites de tentative sont par processus et doivent être complétées par un reverse-proxy pour un vrai pilote. La configuration de proxy ne doit jamais faire confiance arbitrairement à un en-tête X-Forwarded-For.