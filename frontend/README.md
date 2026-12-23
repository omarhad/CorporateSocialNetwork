# Groupomania — frontend

React 18, React Router 7, TypeScript, Vite et Jest/Testing Library.

## Demarrage

Node 22.22.2+ (branche 22) ou Node 24.15.0+ (branche 24), npm.

~~~powershell
npm ci
Copy-Item .env.example .env
npm start
~~~

Adresse locale : http://127.0.0.1:3001. Le backend doit etre configure separement.
Le port peut etre surcharge (ex. npm start -- --port 13021).
REACT_APP_API_URL est une configuration publique de compilation : ne
jamais y placer de secret. Le serveur de developpement ecoute sur
l'interface locale par defaut.

## Validation

~~~powershell
npm test -- --runInBand
npm run typecheck
npm run build
npm audit
~~~

La sortie statique reste build/ ; npm run preview permet de la
verifier localement (pas un serveur de production). Le serveur final
doit renvoyer index.html pour les routes de l'application.

Le seul verrou frontend est package-lock.json. Les overrides de glob,
minimatch et parse5 corrigent des avis npm dans la chaine Jest ; ils
doivent etre reexamines a chaque mise a jour de cet outillage.