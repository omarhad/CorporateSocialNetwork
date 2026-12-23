# CorporateSocialNetwork

Réseau social interne en développement. L’inscription publique reste ouverte. Ne pas déployer avec des données d’entreprise en l’état.

Voir le [plan de modernisation](MODERNISATION.md).

## Développement local

Environnement testé sous Windows avec Node 24, Yarn Classic 1.22.22 et PostgreSQL 17. Utiliser le verrou Yarn dans chaque dossier. Le verrou npm du frontend n’a pas permis une installation reproductible.

1. Préparer une base PostgreSQL vide réservée au développement. Créer les fichiers locaux à partir des deux .env.example. Remplacer toute configuration historique par des valeurs neuves.
2. Dans le backend, renseigner DATABASE_URL et une clé aléatoire JWT_SECRET réservée au serveur. Dans le frontend, conserver uniquement REACT_APP_API_URL et PORT.
3. Depuis backend, exécuter `yarn install --frozen-lockfile`, `yarn prisma generate`, puis `yarn prisma migrate deploy` uniquement sur cette base vide. Lancer `yarn start:dev` sur le port 3000.
4. Depuis frontend, exécuter `yarn install --frozen-lockfile` puis `yarn start`. Ouvrir [l’interface locale](http://localhost:3001).

## Vérification

- Backend — `yarn build`, `yarn test --runInBand` et `yarn test:e2e --runInBand access.e2e-spec.ts` avec Prisma simulé.
- Intégration — créer une autre base vide jetable et appliquer les migrations. Définir TEST_DATABASE_URL et DATABASE_URL avec la même URL de test et fournir un JWT_SECRET de test. Lancer `yarn test:e2e --runInBand`. Cette suite écrit et supprime des données de test.
- Frontend — `yarn test --watchAll=false --runInBand` puis `yarn build`.

## Démonstration Atelier (portfolio)

Sur Windows avec PostgreSQL 17 et les dépendances Yarn installées :

1. Depuis la racine, lancer dans PowerShell: .\scripts\start-demo.ps1
2. Le script crée une instance PostgreSQL isolée sur 127.0.0.1:55433, applique les dix migrations et remplit les trois espaces de données fictives. Le mot de passe du compte omar@demo.invalid est généré localement, jamais versionné. Il est affiché au démarrage.
3. Dans un deuxième terminal, ouvrir frontend, renseigner REACT_APP_API_URL=http://127.0.0.1:3000 dans le fichier .env local, puis lancer avec les variables PORT=3001 et HOST=127.0.0.1 : npm start.
4. Ouvrir http://127.0.0.1:3001, se connecter au compte de démo ou en créer un fictif.

Le script ne modifie aucune base existante. Ne pas exposer cette instance sur Internet.

Parcours : Revue et Lignes ont des contenus distincts. Le flux SSE authentifié renvoie un snapshot à chaque changement et se reconnecte en cas de coupure ; le lecteur retrouve un message exact, conserve son brouillon en cours et peut désactiver les tracés. Les non-lus et la reprise de lecture sont stockés localement par utilisateur. Stories stocke les vidéos MP4/WebM au maximum 15 Mo dans la base de démo, les commentaires et les réactions dans PostgreSQL ; le navigateur charge un blob après contrôle du JWT. L'interface limite la durée à 60 secondes ; validation serveur complète et stockage objet restent à industrialiser.

Contrôle reproductible sur la base de démo démarrée : node scripts/check-portfolio.cjs [chemin-vers-un-mp4-de-test]. Le script ajoute exclusivement des utilisateurs / contenus QA fictifs. Sans fichier vidéo, le contrôle d'upload est explicitement omis.

Revue accepte aussi jusqu’à quatre photos de 5 Mo chacune (JPEG, PNG, GIF, WebP), via sélection, glisser-déposer ou collage ; les images sont stockées dans la base et servies uniquement aux membres authentifiés. Stories propose le filtre Gardées et un passage vertical animé de 340 ms, désactivé si le système demande une réduction des animations.
