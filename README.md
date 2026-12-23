# CorporateSocialNetwork

Réseau social interne en développement. L'inscription est ouverte en démonstration locale ; en production, elle exige une invitation nominative à usage unique et à durée limitée. Ne pas déployer avec des données d'entreprise sans la validation définie dans SECURITY.md.

Voir le [plan de modernisation](MODERNISATION.md).

## Développement local

Environnement testé sous Windows avec Node 24, Yarn Classic 1.22.22 et PostgreSQL 17. Le backend utilise Yarn Classic et son verrou ; le frontend utilise npm et package-lock.json avec Vite. PostgreSQL doit fournir la collation ICU « und-x-icu » pour les mentions accentuées.

1. Préparer une base PostgreSQL vide réservée au développement. Créer de nouveaux paramètres de développement à partir des exemples. Ne pas relire ni réutiliser les anciens fichiers .env.
2. Dans le terminal backend, fournir explicitement DATABASE_URL (base isolée) et JWT_SECRET (clé aléatoire de 32 octets minimum), avant Prisma et le démarrage. Aucun chargement implicite de l'ancienne configuration. Dans le frontend, conserver uniquement REACT_APP_API_URL et PORT.
3. Depuis backend, exécuter `yarn install --frozen-lockfile`, `yarn prisma generate`, puis `yarn prisma migrate deploy` uniquement sur cette base vide. Lancer `yarn start:dev` sur le port 3000. Pour une démo stable sans surveillance, arrêter le serveur, exécuter `yarn build`, puis `yarn start:prod` ; ne pas compiler et surveiller simultanément le même dossier dist.
4. Depuis frontend, exécuter `npm ci` puis `npm start`. Ouvrir [l’interface locale](http://localhost:3001).

## Vérification

- Backend — `yarn build`, `yarn test --runInBand` et `yarn test:e2e --runInBand access.e2e-spec.ts` avec Prisma simulé.
- Intégration — créer une autre base vide jetable et appliquer les migrations. Définir TEST_DATABASE_URL et DATABASE_URL avec la même URL de test et fournir un JWT_SECRET de test. Lancer `yarn test:e2e --runInBand`. Cette suite écrit et supprime des données de test.
- Frontend — `npm test -- --runInBand` puis `npm run build`.

## Démonstration Groupomania (portfolio)

Sur Windows avec PostgreSQL 17 et les dépendances backend/frontend installées :

1. Depuis la racine, lancer dans PowerShell: .\scripts\start-demo.ps1
2. Le script crée une instance PostgreSQL isolée sur 127.0.0.1:55433, applique les migrations disponibles et remplit les trois espaces de données fictives. Le mot de passe du compte omar@demo.invalid est généré localement, jamais versionné. Il est affiché au démarrage.
3. Dans un deuxième terminal, ouvrir frontend, renseigner REACT_APP_API_URL=http://127.0.0.1:3000 dans le fichier .env local, puis lancer avec les variables PORT=3001 et HOST=127.0.0.1 : npm start.
4. Ouvrir http://127.0.0.1:3001, se connecter au compte de démo ou en créer un fictif.

Le script ne modifie aucune base existante. Ne pas exposer cette instance sur Internet.

Parcours : Revue et Lignes ont des contenus distincts. Le flux SSE authentifié partage un état borné des 100 dernières discussions (50 commentaires récents par discussion), envoie des deltas et se reconnecte en cas de coupure. La pagination permet de retrouver l’historique, y compris les messages sortis de la fenêtre lors d’une rafale. Il ne garantit pas la livraison événement par événement. Le lecteur retrouve un message exact, conserve son brouillon en cours et peut désactiver les tracés. Les non-lus et la reprise de lecture sont stockés localement par utilisateur. Stories stocke les vidéos MP4/WebM au maximum 15 Mo dans la base de démo, les commentaires et les réactions dans PostgreSQL ; le navigateur charge un blob après contrôle du JWT. L’API contrôle aussi la durée (1–60 s), la structure du média et son décodage réel. Le stockage objet reste à industrialiser.

Contrôle reproductible sur la base de démo démarrée : node scripts/check-portfolio.cjs [chemin-vers-un-mp4-de-test]. Le script ajoute exclusivement des utilisateurs / contenus QA fictifs. Sans fichier vidéo, le contrôle d'upload est explicitement omis.

Revue accepte aussi jusqu’à 25 photos de 5 Mo chacune, dans la limite de 50 Mo au total (JPEG, PNG, GIF, WebP), via sélection, glisser-déposer ou collage ; les images sont stockées dans la base et servies uniquement aux membres authentifiés. Stories propose le filtre Gardées et un passage vertical animé de 340 ms, désactivé si le système demande une réduction des animations.


## Validation et mesures de sécurité

Consulter [SECURITY.md](SECURITY.md) avant toute exposition réseau. En production, fournir explicitement DATABASE_URL, JWT_SECRET, CORS_ORIGINS et FFMPEG_PATH dans l'environnement du processus. Émettre une invitation individuelle de 24 h avec node scripts/issue-invite.cjs --email ADDRESS --confirm ADDRESS depuis backend. Transmettre le code une seule fois par un canal privé ; il est stocké uniquement sous forme hachée et consommé atomiquement. Le workflow GitHub Actions Validation compile les deux applications, exécute les tests et applique les migrations sur PostgreSQL isolé. Le résultat de ce workflow ne remplace ni la rotation des secrets historiques, ni les tests de charge ou un audit de sécurité.

Le profil accepte un avatar modifiable (5 Mo maximum), validé et conservé dans la base ; seules ses métadonnées sont incluses dans les listes, le média est servi après authentification. Dans Revue, les photos sont consultables en grand et le bloc de commentaires de l'article principal est dépliable. Voir [la recette responsive](frontend/UI_ACCEPTANCE.md).

## Administration

La console est accessible aux seuls administrateurs actifs sur `/admin`. Elle regroupe les indicateurs, la gestion des rôles et statuts, la modération des annonces, discussions, stories et commentaires, ainsi que l'historique des actions. Voir [spécification, sécurité et recette Administration](ADMINISTRATION.md) pour initialiser un premier administrateur et reproduire les tests locaux.