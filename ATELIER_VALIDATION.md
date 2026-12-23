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
