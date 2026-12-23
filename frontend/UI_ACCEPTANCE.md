# Recette d'interface responsive

## Exécution reproductible

Le script `scripts/check-responsive.cjs` est une recette locale en navigateur Chromium headless, distincte de l'onglet de travail. Utiliser uniquement une instance de démonstration isolée, peuplée de discussions et de vidéos : il connecte le compte de démonstration, vérifie les clics et déconnecte. Aucune inscription, publication, réponse, modification de profil ou réaction serveur n'est soumise. Les favoris manipulés ne vivent que dans les contextes navigateur éphémères.

Prérequis : API locale et interface démarrées (par défaut `http://127.0.0.1:3001`), compte démo disponible, Node, Chromium et `playwright-core`. La recette a été exécutée avec Playwright Core 1.66.1, Chromium headless. Pour ne pas ajouter de dépendance de production, le module peut être installé dans un dossier de test séparé :

```powershell
$runner = Join-Path $env:TEMP 'groupomania-playwright'
npm install --prefix $runner playwright-core@1.66.1
node (Join-Path $runner 'node_modules/playwright-core/cli.js') install chromium --only-shell
$env:PLAYWRIGHT_MODULE = Join-Path $runner 'node_modules/playwright-core'
$env:QA_EMAIL = '<email du compte démo>'
$env:QA_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Mot de passe démo' -AsSecureString)).Password
$env:QA_OUTPUT = Join-Path $env:TEMP 'groupomania-ui-result'
node scripts/check-responsive.cjs
Remove-Item Env:QA_PASSWORD
```

Variables optionnelles : `QA_ORIGIN` (origine locale), `QA_BROWSER` (chemin de l'exécutable Chromium), `QA_VIEWPORTS` (tableau JSON d'objets width/height). Les captures et le fichier `result.json` sont créés dans `QA_OUTPUT`, jamais dans le dépôt par défaut. Ne pas versionner ces captures, les comptes de test ou leurs identifiants.

## Vérifications d'acceptation

- Connexion et inscription : header public sans menus protégés, bascule entre les formulaires, refus d'une confirmation de mot de passe différente sans envoi.
- Revue : navigation, filtres, ouverture/fermeture de brouillon, aperçu puis retrait de photo, ouverture de commentaires sans envoyer de message.
- Lignes : filtres multiples indépendants, masquer/réafficher les tracés, glissement horizontal s'il existe un débordement interne, sélection de la zone **message** (le centre de la ligne peut être volontairement réservé aux fils interactifs).
- Stories : vidéo suivante, ouverture/fermeture des commentaires, favori/filtre gardées, lecture/pause. Aucune réaction ou publication serveur.
- Profil : ouverture et saisie sans enregistrement ; Annuaire : recherche sans résultat, navigation inter-pages puis déconnexion.
- Toutes : débordement horizontal du document absent, contrôles d'en-tête visibles sans chevauchement, mêmes positions et dimensions sur les cinq écrans authentifiés, couleurs par mode approuvées, liens sans soulignement par défaut, header sticky pendant le scroll réel quand le document défile, retour de navigation et redimensionnement sans rechargement complet.
- Titre et badge de chaque espace : Revue, Lignes, Stories. Les références à l'atelier dans les contenus d'exemple restent du contenu, pas une fonctionnalité de sélection d'espace.

## Limites

Il s'agit d'une recette Chromium Windows à viewport paramétré, pas d'une certification de tous les navigateurs ni d'un essai sur téléphone physique. Le paysage conserve le format portrait du clip, donc sa largeur est naturellement réduite. À 320 px, les aperçus des messages peuvent être plus courts pour respecter la largeur des cinq fils ; la discussion détaillée reste accessible. Les tests de clic ne soumettent aucune mutation de données ; les tests backend couvrent la persistance et les autorisations.

## Résultat de la recette corrigée du 23 décembre 2026

| Viewport Chromium | Connexion | Inscription | Revue | Lignes | Stories | Profil | Annuaire |
|---|---|---|---|---|---|---|---|
| 1440 × 900 | OK | OK | OK | OK | OK | OK | OK |
| 1024 × 768 | OK | OK | OK | OK | OK | OK | OK |
| 768 × 1024 | OK | OK | OK | OK | OK | OK | OK |
| 390 × 844 | OK | OK | OK | OK | OK | OK | OK |
| 320 × 640 | OK | OK | OK | OK | OK | OK | OK |
| 844 × 390 (paysage) | OK | OK | OK | OK | OK | OK | OK |

**42 écrans et parcours vérifiés, zéro échec.** 33 écrans réellement défilables ont passé le contrôle sticky par changement de position ; 9 tenaient dans le viewport. Les interactions de filtre, commentaires, brouillon, navigation et favoris locaux, le redimensionnement sans rechargement et la déconnexion ont réussi sur les six formats. Aucun POST/PUT/DELETE applicatif non prévu et aucune erreur JavaScript de page dans le navigateur. Les palettes sont validées par valeurs RGB : Revue/Profil/Annuaire crème #fbf9f2 et rouge #c6391b, Lignes #121318 et vert #c6f974, Stories noir #0e0e10 et corail #ff7654. Même géométrie des contrôles d'en-tête (tolérance 1 px), sans perte d'élément à 320 px ; écart logo/action 21 px après correction.

Défauts effectivement observés puis corrigés : chevauchement du menu et du bouton de création à 1024 px, débordement à 768 px, menu différent sur Profil/Annuaire, recouvrement du bouton de fermeture des commentaires Stories sur petit écran, zone flèches interceptant le bouton de commentaires en paysage, flèche suivante pointant vers le haut, disposition paysage trop haute. Les titres de navigation ont été nettoyés pour ne pas présenter un espace de travail fictif.

## Dernière recette après les évolutions Revue, avatar et animations

La matrice complète de 42 écrans et parcours a été rejouée avec les six viewports ci-dessus : **42/42, zéro échec**, toujours 33 scrolls réels avec header fixe et 9 écrans tenant dans le viewport. Les commentaires de l'article principal restent dépliés par défaut et se replient/se rouvrent avec transition, flèche droite/bas et état accessible. Le contenu replié est inert et ses champs désactivés. La visionneuse s'ouvre par clic sur une photo, permet suivant/précédent si plusieurs et se ferme avec Escape sans fermer le dialogue de discussion qui l'a ouverte. Le mode mouvements réduits a été vérifié à 390 × 844. Les styles par espace restent distincts et les coordonnées du header identiques ; le défaut de décalage lié au marqueur animé a été corrigé puis vérifié sur les six formats. Aucun POST/PUT/DELETE applicatif non prévu et aucune erreur JavaScript de page.

La photo de profil a également été vérifiée dans un vrai navigateur, avec un **nouveau compte de démonstration synthétique** à 390 × 844 : inscription, aperçu, upload HTTP 200, avatar partagé header/profil, conservation d'un brouillon de profil non enregistré, rechargement et persistance, affichage dans l'annuaire, retrait confirmé, suppression du seul compte de test (HTTP 200). Le compte démo habituel et les données de l'utilisateur n'ont pas été modifiés. Le script crée et nettoie ce compte ; à lancer exclusivement sur une base de démonstration locale :

```powershell
node scripts/check-avatar.cjs
```

Il réutilise `PLAYWRIGHT_MODULE`, `QA_BROWSER`, `QA_ORIGIN`, `QA_OUTPUT`, et accepte `QA_API_ORIGIN` (par défaut http://127.0.0.1:3000), `QA_AVATAR_IMAGE` (par défaut une illustration locale). Les identifiants sont générés en mémoire et ne sont ni journalisés ni versionnés.

Tests React : 21 tests réussis, contrôle TypeScript sans émission et compilation optimisée CI réussis ; la recette visuelle Chromium ne remplace toujours pas les essais sur appareils physiques et autres navigateurs.
