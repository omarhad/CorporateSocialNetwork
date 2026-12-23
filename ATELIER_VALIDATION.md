# Atelier — bilan de validation du portfolio

Source : [Pilotage et roadmap](https://app.notion.com/p/43d0df390c6b81d6b96cc6c8d4e3540f).

## Fonctions livrées sur la branche

- Revue : mise en page et illustrations de la maquette, annonces et commentaires persistés ; curseur temporel avec histogramme et variation du nombre de messages ; mentions, non-lus et réactions ; contrôle d'auteur au serveur.
- Lignes : discussions séparées du forum, carte avec tracés du sujet, sélection/touche Entrée sur une réponse, isolation d'un fil ; SSE avec authentification, reconnecte avec snapshot complet ; brouillons par discussion, indicateur de nouveaux messages et retour au direct ; possibilité de masquer le graphe pour comparer la lisibilité et le coût de calcul.
- Stories : séquences Canvas originales, vidéos MP4/WebM authentifiées, limite de taille 15 Mo, commentaire et réaction persistants ; navigation au clavier, molette et geste vertical, pause et reprise, son, favoris locaux.
- Démo : base PostgreSQL isolée, compte et données fictifs, script de démarrage et script de vérification. Pas de fédération d'identité ni de migration historique.

## Preuves du 23 décembre 2026

- Compilation backend et frontend réussies ; 10 tests unitaires backend, 14 tests d'accès API et 4 tests React.
- Neuf migrations rejouées sur une base PostgreSQL 17 vide.
- 25 assertions d'intégration sur deux membres fictifs : inscription, login, restauration de session, persistance Revue, refus d'édition d'un autre auteur, séparation Lignes, authentification SSE, réception et reconnexion, stories/commentaires/réactions, upload MP4, téléchargement d'octets identiques, refus d'accès média anonyme.
- Dans le navigateur : clic sur la réponse de Jo à 11:39 (elle demande les cadres avant 14 h) et surlignage du message exact. Vidéo MP4 CC0 de MDN 5,055 s : lecture réelle, ouverture du panneau de commentaires avec arrêt à 3,535 s, commentaire envoyé sans déplacement de la vidéo, reprise à 3,801 s ; son activé. Le fichier vidéo est un échantillon de test local, non versionné.
- Les contrôles d'affichage à 320/390 px et le test tactile sur téléphone physique restent distincts. Aucun essai par trois personnes, aucun audit externe. Ne pas prétendre avoir effectué ces validations.

## Pitch de deux minutes

1. Revue : retrouver le tirage au moyen de l'histogramme et du curseur ; commenter l'annonce et recharger pour constater la persistance.
2. Lignes : cliquer sur la demande de Jo « apporter les cadres avant 14 h », isoler le sujet ; répondre depuis un second compte et observer la réception en direct sans perdre le brouillon.
3. Stories : lire le clip, ouvrir les commentaires, publier une réponse puis reprendre au même instant.
4. Preuves techniques : séparation des espaces, refus d'édition d'un autre auteur, authentification du média, migrations et tests reproductibles.

## Limites avant exposition réseau

L'application et la base sont conçues pour une démo locale fictive. Les anciens secrets présents dans l'historique Git doivent être révoqués ; ne pas réécrire l'historique sans accord séparé. Le code publié ne doit pas embarquer les fichiers .env, la base ou les données QA. Prévoir gestion d'organisation, contrôle de durée et sécurité des fichiers côté serveur, politique de rétention, contrôle CORS de déploiement, limitation de débit et charge réelle avant un pilote.

## Corrections après revue utilisateur

- Import de quatre photos maximum : choix, glisser-déposer, Ctrl-V, aperçu et retrait avant publication. Migration additive appliquée à la base de démo sans perte de données.
- Les filtres de Lignes affichent les titres entiers et passent à la ligne selon la place.
- Stories : accès aux vidéos gardées, glisser-déposer et collage de fichiers vidéo, passage vertical animé dans les deux sens.
- Connexion et inscription : même identité visuelle que Revue, libellés français, champs accessibles et validation de la confirmation du mot de passe.
- Contrôles photo sur la base de démonstration : deux images persistantes, octets identiques, accès anonyme refusé, faux JPEG rejeté. Animation, titre complet, connexion et inscription vérifiés visuellement dans le navigateur.

## Interactions du 23 décembre — citations et émojis

- Les champs de réponse Revue (article et lecteur), Lignes et Stories disposent d’un sélecteur d’émojis accessible au clavier, insérés au curseur sans soumettre le formulaire. Le composeur de publication utilise le même composant. Les limites serveur et la saisie Unicode sont conservées.
- Lignes : chaque message (y compris celui qui ouvre la discussion) possède une action de réponse ciblée pour tout membre actif. La citation s’affiche avant envoi et peut être annulée. Elle est persistante grâce à la migration additive `20261223174000_line_message_replies` ; les références à une autre discussion sont refusées. Cliquer sur la citation retrouve son message. La modération d’un message cité conserve les réponses et retire sa référence, sans conserver son texte supprimé.
- Tests React et HTTP : insertion d’émoji au curseur, annulation et refus de cible étrangère, citation racine et commentaire, relecture après persistance et conservation des réponses lors de la suppression. 18 parcours navigateur supplémentaires sur six formats (membre normal, trois modes, sans publication dans la démo). Migration appliquée sur démo locale et base de recette isolée. Aucun push.
## Réactions sur les messages et commentaires

- Chaque message de Lignes (racine et réponses), ainsi que chaque commentaire de Revue (article en ligne ou lecteur), propose un pouce, des compteurs par émoji, une palette rapide et une saisie d’émoji personnalisé. Un nouveau clic retire uniquement sa propre réaction. Les membres ordinaires ont les mêmes droits que l’administrateur. Le cœur des articles Revue reste inchangé.
- `PUT /like/reaction/:type/:id` (JWT, DTO strict, un émoji Unicode valide, état actif booléen, huit réactions maximum par membre et message). Identité issue de la session ; unicité par message/membre/émoji, requête idempotente et suppression en cascade après modération. Nouveau modèle de réactions additif sur les deux bases locales. Le temps réel de Lignes diffuse les compteurs ; les réactions Revue persistent après actualisation. Aucun ancien like de message/commentaire dans la démo avant migration.
- 33 tests React, 17 tests unitaires serveur, 31 tests accès/intégration PostgreSQL réussis ; TypeScript des deux projets. Recette réelle avec deux membres fictifs : ajout, affichage chez le second en direct, retrait, réponse Lignes après actualisation et commentaire Revue ; aucune réaction de test conservée. Captures vérifiées sur 320 et 1440 px. Aucun push.