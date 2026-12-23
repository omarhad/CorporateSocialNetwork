# Demonstration GitHub Pages

Cette branche contient uniquement une variante portfolio du frontend de Groupomania.
L'application utilise le meme design et les memes composants que main, mais un adaptateur HTTP
local remplace l'API NestJS. Le compte et les contenus sont fictifs, les actions restent dans la
memoire du navigateur et sont reinitialisees apres actualisation. Les flux Lignes et les statistiques
sont des simulations. Aucun vrai compte, mot de passe, serveur, base de donnees ou fichier utilisateur
n'est connecte. Ne pas saisir de donnees personnelles.

Construction : depuis frontend, npm ci, npm run build.
Tester via un serveur statique sous /CorporateSocialNetwork/ ; la navigation utilise le fragment #.
La branche gh-pages contient uniquement les fichiers compiles ; main reste l'application complete.
Le lancement en production necessite toujours un serveur NestJS, PostgreSQL et la checklist SECURITY.md.
