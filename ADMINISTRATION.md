# Groupomania — spécification Administration

## 1. Objectif et périmètre

Compléter le portfolio comme application réelle, sans inventer d'organisation ou de canal de travail. Le produit est aujourd'hui mono-instance, avec Revue, Lignes et Stories. L'administration est une page réservée aux comptes autorisés. Elle prolonge le rôle `isAdmin` du modèle utilisateur existant : aucun nouveau rôle de modérateur indépendant n'est imposé. Sources : MODERNISATION.md, ATELIER_VALIDATION.md, [pilotage et roadmap](https://app.notion.com/p/43d0df390c6b81d6b96cc6c8d4e3540f) et demande de finalisation d'Omar du 23/12. La roadmap ne définissait pas d'écran d'administration ; les règles ci-dessous complètent ce besoin.

## 2. Parcours fonctionnels

| ID | Besoin | Critère d'acceptation |
|---|---|---|
| ADM-01 | Entrer dans l'administration | L'entrée Administration est visible seulement à un administrateur actif ; URL directe bloquée pour un membre ; l'API impose les droits indépendamment de l'interface. |
| ADM-02 | Vue d'ensemble | Totaux issus de la base : comptes, actifs/suspendus, administrateurs, annonces, discussions, stories, commentaires. Pas de compteurs fictifs. |
| ADM-03 | Retrouver un compte | Recherche par nom, prénom ou adresse, résultats paginés (20 par défaut), état actif/suspendu, rôle membre/admin et actions explicites. Aucun mot de passe, contenu d'avatar ou jeton dans la réponse. |
| ADM-04 | Déléguer / retirer le rôle | Après confirmation, un admin actif peut promouvoir ou rétrograder un autre compte ; le changement se reflète dans les réponses et les droits serveur. Impossible de s'auto-rétrograder ou d'éliminer le dernier administrateur actif. |
| ADM-05 | Suspendre / réactiver | Après confirmation, suspendre un autre compte sans effacer ses publications. Connexion et appels protégés refusés à un compte suspendu ; un flux de discussion déjà ouvert se ferme ; la réactivation rend possible une nouvelle connexion. Ne pas s'auto-suspendre. |
| ADM-06 | Modérer les contenus | Chercher et paginer Revue, Lignes, Stories et commentaires individuels séparément ; visualiser titre/extrait, auteur, date et nombre de réponses ; ouvrir un aperçu détaillé (texte intégral, photos agrandissables, vidéo lisible et contexte du commentaire ciblé) avant de pouvoir supprimer. Après confirmation explicite, supprimer le contenu sélectionné via une opération atomique, y compris les dépendances selon le modèle existant. Une annulation n'envoie aucune mutation. |
| ADM-07 | Historique | Journal paginé des actions sensibles (rôles, suspension, modération) : date, type d'action, auteur et cible identifiables, détail minimal. Jamais de mot de passe, jeton, données privées superflues ni média. Une action échouée ne doit pas produire un faux succès. |
| ADM-08 | Identité & ergonomie | Même en-tête et dimensions que Profil/Annuaire/Revue, sticky et palette crème ; état actif, boutons/rayons/typo cohérents. Les navigations restent disponibles. 320, 390, 768, 1024, 1440 px et paysage : pas de débordement horizontal de la page, boutons et champs utilisables, confirmations accessibles au clavier, focus visible. Transitions courtes et respect du mouvement réduit. |
| ADM-09 | Résilience | Chargement, vide, erreurs, action en cours et refus d'autorisation visibles. Aucune action répétée involontairement ; une mutation confirmée rafraîchit les données et le journal. |
| ADM-10 | Initialisation | Aucun compte administrateur par défaut ni promotion à l'inscription. Initialisation explicite du premier admin depuis la CLI par un opérateur disposant des droits DB, sur une instance identifiée. Aucun changement de rôle du compte personnel d'Omar pour les tests. |

## 3. Règles de sécurité

- Aucun droit dérivé d'un champ transmis par le client ou d'un rôle en cache dans le navigateur. Autoriser côté serveur sur l'identité réellement authentifiée et son statut courant. Aucun administrateur implicite par adresse e-mail.
- Validation stricte des entrées (types, pagination bornée, recherche, identifiants) ; réponses minimales. Les routes annuaire et profil ordinaires ne deviennent pas un annuaire administratif.
- Protéger les invariants de rôle/statut dans la transaction, empêcher les chemins alternatifs de contourner les règles. Journaliser les mutations administratives réussies. Les médias et commentaires relatifs à un contenu supprimé suivent la suppression existante.
- Ne pas donner à l'administration la possibilité de lire des mots de passe, récupérer des tokens, impersonner un membre ou exporter toutes ses données. Pas de modification ou suppression de compte réel pour la recette.
- Tester l'accès anonyme, membre, administrateur, compte suspendu, session déjà ouverte, et les transitions rôle/statut. Les tentatives interdites restent sans effet. Tester le retrait du dernier administrateur et l'annulation d'une confirmation.
- Première livraison locale exclusivement. La version publique GitHub ne change pas sans nouvelle validation d'Omar. Pas de mise en production.

## 4. Contrat API

Routes /admin protégées par JWT et droit administrateur actif. Les listes sont paginées, filtrables et ordonnées de manière déterministe. Une permission absente donne 401/403 ; cible absente 404 ; entrée invalide 400 ; opération conflictuelle 409 ou refus explicite.

| Méthode | Route | Fonction |
|---|---|---|
| GET | /admin/overview | Compteurs agrégés |
| GET | /admin/users?search=&page=1 | Comptes |
| PATCH | /admin/users/:id | Modification isAdmin / isActive |
| GET | /admin/content?kind=revue\|lignes\|stories\|commentaires&search=&page=1 | Modération |
| GET | /admin/content/:kind/:id?page=1 | Aperçu du contenu et du contexte (50 commentaires par page, total visible), sans mutation ni données privées superflues |
| DELETE | /admin/content/:kind/:id | Suppression ciblée |
| GET | /admin/audit?page=1 | Historique |

Les contrats de réponse détaillés sont définis par les DTO, sélections et tests du backend. Le frontend réutilise le client API authentifié.

## 5. Recette et sortie

- Migration additive sur une base PostgreSQL isolée, sans effacer les données existantes ; Prisma generate et compilation backend/React.
- Tests unitaires et HTTP, puis vérification réelle via deux ou trois comptes synthétiques : membre non autorisé, admin, compte cible suspendu/réactivé ; publication puis modération et preuve dans l'historique. Contrôler que la suppression d'un commentaire ne supprime pas la publication.
- Recette navigateur par clics : navigation, filtres, pagination si le jeu le permet, confirmation/annulation, retour d'erreur, changement de rôle, suspension/réactivation, modération, journal. Vérifier les palettes, les alignements, le header sticky, les tailles 320/390/768/1024/1440 et paysage, et le comportement de la barre de défilement superposée.
- Documenter preuves, limites et compte de test local si nécessaire. Les essais physiques, charge, fournisseurs d'identité, audit public externe, politique de conservation et rotation des secrets historiques restent des prérequis distincts pour une véritable exploitation. Ni hébergement public ni push ne font partie de cette recette.

## 6. Hors périmètre

Gestion multi-organisation, rôles à permissions granulaires, signalements avec file de traitement et appels, restauration des contenus définitivement retirés, SSO et audit de conformité. Ces fonctions demandent une décision produit et des règles métier supplémentaires ; ne pas les présenter comme disponibles.

## 7. Mise en service locale et résultats — 23 décembre 2026

Le premier administrateur est créé après inscription d'un compte identifié. Depuis `backend`, avec la variable `DATABASE_URL` explicitement configurée pour la base voulue :

```powershell
node scripts/bootstrap-admin.cjs --email administration@demo.invalid --confirm administration@demo.invalid
```

La commande est volontairement limitée à une base sans administrateur ; aucun rôle admin n'est accordé par défaut. Une deuxième initialisation est refusée. Ensuite, utiliser la console d'administration pour les autres comptes. L'instance de démonstration locale déjà installée dispose d'un compte fictif séparé `administration@demo.invalid` ; le mot de passe est généré localement, jamais intégré au dépôt. L'accès est disponible sur http://127.0.0.1:3001/admin après connexion.

### Preuves de recette

- Migration additive `20261223170000_administration` appliquée à PostgreSQL de recette vierge (13 migrations réussies) puis à la base de démonstration nommée, sans effacer ni modifier les comptes existants.
- 17 tests unitaires serveur, 23 tests HTTP d'accès simulés, 5 tests HTTP d'administration avec PostgreSQL réel, 26 tests React réussis ; contrôles TypeScript réussis.
- `scripts/check-admin.cjs` : 134 assertions API et navigateur réussies ; comptes fictifs, recherche et pagination, permissions, promotion/rétrogradation, suspension/réactivation, fermeture du SSE ouvert, révocation persistante du jeton, suppression de commentaires indépendante des contenus, confirmations/annulations, journal, 30 captures sur six tailles, positions et dimensions de l'en-tête (tolérance 1 px), contrôle sticky, absence de débordement et d'erreurs JavaScript.
- `frontend/scripts/check-responsive.cjs` : 42/42 écrans et parcours supplémentaires avec le compte administratif de démonstration, zéro échec. La structure de l'en-tête reste commune, les palettes Revue/Lignes/Stories restent distinctes.
- Correction d'un défaut constaté en recette : l'ouverture d'une confirmation réservait 10 px de gouttière et pouvait désancrer le header. La réservation de largeur est supprimée ; le verrou de défilement s'applique au document, pas au conteneur sticky. Géométrie vérifiée avant et pendant les confirmations sur six tailles.
- Aucun push ni merge. Tests sur Chromium Windows, viewports simulés ; aucun test sur téléphone physique ni charge de production.

### Reproduire les tests

Utiliser une instance locale isolée et des comptes fictifs. Les tests administratifs réels requièrent un `TEST_DATABASE_URL` identique au `DATABASE_URL` de recette, jamais une base réelle. Depuis `backend` :

```powershell
npm.cmd test -- --runInBand
npm.cmd run test:e2e -- --runInBand test/access.e2e-spec.ts
npm.cmd run test:e2e -- --runInBand test/admin.e2e-spec.ts
```

Pour `scripts/check-admin.cjs`, utiliser la base jetable `csn_admin_review` sur 127.0.0.1:55434 ; démarrer une API de recette sur 127.0.0.1:13000 avec cette base et une interface locale sur 3001. Le scénario redirige les appels API uniquement dans ses contextes de navigateur temporaires. Il laisse les fixtures dans la base jetable ; ne jamais utiliser une base de production. Renseigner `PLAYWRIGHT_MODULE`, `QA_BROWSER`, `DATABASE_URL` et éventuellement `QA_OUTPUT`, puis exécuter `node scripts/check-admin.cjs` depuis la racine. Les captures restent hors dépôt.

### Complément de recette — aperçu de modération

- Le bouton Prévisualiser ouvre le contenu réel avant toute suppression : texte, auteur, date, médias agrandissables, vidéo avec commandes, commentaires et contexte du commentaire ciblé. Une confirmation distincte protège la suppression. Le retour ou l’annulation ne modifie rien.
- Vérification du contrôle d’accès sur le nouveau GET (401 anonyme, 403 membre, 404 type/cible erronés) et des quatre catégories sur PostgreSQL isolé. Aucune donnée binaire ni secret dans le JSON d’aperçu.
- 26 tests React, 17 tests unitaires serveur, 28 tests d’intégration/accès réussis ; compilation TypeScript des deux projets réussie. 24 parcours réels d’aperçu et d’annulation sur les six formats d’écran, captures visuelles vérifiées après les transitions. Les contenus de démo sont conservés. Aucun push.
### Suppression individuelle depuis un aperçu

L’aperçu propose une action distincte sur chaque commentaire de Revue, Lignes ou Stories. Confirmation explicite et journalisation ; la publication, la discussion ou la story et les autres commentaires restent inchangés. Après suppression, l’aperçu reste ouvert et est actualisé. Les commentaires sont paginés (50 par page) ; retirer le commentaire ciblé depuis l’onglet Commentaires ferme son aperçu. Les tests React et HTTP isolés valident ces comportements.
### Évolution de l’activité

Sous les cartes de Vue d’ensemble, graphique quotidien sur les 14 derniers jours calendaires (heure de Paris), avec quatre séries : publications Revue, discussions Lignes, stories et commentaires (Revue/Lignes/Stories). `GET /admin/activity` est réservé aux administrateurs actifs. Les jours sans création valent zéro ; le jour en cours est partiel. Les chiffres comptent les contenus conservés en base par date de création, et non un historique immuable d’événements. Détail accessible par clic ou sélection de la date, sans défilement horizontal. Vérification réelle sur 320 et 1440 px, 14 colonnes, quatre séries, aucun débordement ; 31 tests React et 17 tests unitaires serveur réussis après intégration.