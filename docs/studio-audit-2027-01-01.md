# Audit WarLike Studio — 2027-01-01

Analyse du site déployé (https://warlike-studio.pages.dev/, version 0.21.0,
conforme au `main` du dépôt, commit `560df4198b`) et du dépôt, demandée par
Hardi. Méthode : lecture du site public, inventaire du dépôt, recherche des
violations des règles d'`AGENTS.md`, mesure des fichiers servis. Aucun test
navigateur interactif ni matériel audio n'a été utilisé pour cet audit : ce
qui n'a pas été mesuré est dit comme tel (WL-HONEST-001).

## Ce qui fonctionne

- **Le site déployé répond et sert la version du dépôt** (0.21.0, export MP3
  inclus) : pas de dérive entre `main` et la production constatée.
- **Local d'abord** : tout l'audio est traité sur l'appareil, projets en
  IndexedDB et fichier `.chayah` portable, Studio Cloud facultatif derrière
  une façade de même origine (`functions/`) avec cookie HttpOnly, contrôle
  d'origine, limites de taille de corps et en-têtes privés.
- **Sécurité web** : CSP stricte dans `dist/_headers` (scripts du site
  uniquement, empreintes pour les scripts en ligne), `nosniff`, pas d'`eval`,
  pas de gestionnaire `onclick=`, pas de `catch` vide, pas de suffixe `?v=`
  sur les modules, aucun TODO/FIXME relevé par recherche dans le code.
- **Validation des projets** : `dist/project-validation.js` refuse les
  fichiers non reconnus et neutralise les valeurs injectées dans le HTML
  (identifiants, couleurs, longueurs), avec tests de non-régression.
- **Couverture de tests** : 409 fichiers de tests (Node et scénarios
  navigateur Playwright), 58 workflows GitHub, `npm run check`, `npm test`
  et `npm run build` (syntaxe, imports, enregistrements acoustiques et
  vocaux vérifiés par empreinte) lancés en CI sur chaque PR.

## Défauts et risques relevés

1. **Démarrage lourd (corrigé dans cette PR).** `dist/index.html` chargeait
   **53 feuilles de style bloquantes** (531 887 octets) avec
   `Cache-Control: no-cache` : 53 requêtes revalidées avant le premier
   affichage, surtout coûteuses sur mobile. Regroupées en 4 requêtes
   (`styles-core.css`, les deux feuilles `design-system/`,
   `styles-faces.css`) dans le même ordre de cascade, paquets générés par
   `scripts/css-bundles.mjs` et vérifiés par `npm run build`.
2. **JavaScript de démarrage volumineux (non corrigé ici).** `dist/` compte
   329 modules JS (2 409 052 octets) ; `dist/app.js` seul fait 398 166
   octets et importe statiquement 152 modules, tous téléchargés et analysés
   avant que le studio soit prêt. Piste : charger à la demande les faces de
   plugins et les banques de démos, et/ou `modulepreload` ciblé. À mesurer
   dans un navigateur avant/après, pas à estimer.
3. **Pas d'installation PWA** : aucun manifeste, donc pas d'ajout à l'écran
   d'accueil ni de fonctionnement hors ligne déclaré, alors que l'audio est
   déjà local. À décider par Hardi (icônes, stratégie de cache compatible
   avec `no-cache`).
4. **Validation physique toujours ouverte (issue #69, P0).** Enregistrement
   avec 1 et 2 micros réels, endurance 30–60 minutes, latence casque mesurée
   sur matériel, restauration sur deux appareils, écoute humaine des démos :
   rien de tout cela n'est démontré par la CI. Le studio ne doit pas être
   annoncé « prêt à la production » avant ces preuves.
5. **Accessibilité partielle** : `lang="fr"`, viewport et 49 `aria-label`
   dans la page principale, mais 113 boutons dont beaucoup reposent sur le
   titre seul ; pas d'audit clavier/contraste/lecteur d'écran enregistré.

## Limites de cet audit

- Le rendu visuel, la lecture audio, l'enregistrement micro et les
  performances réelles (temps de démarrage, latence) n'ont pas été mesurés
  ici : les scénarios navigateur de la CI et la recette de Hardi sur son
  appareil restent les preuves.
- Les mesures ci-dessus sont des tailles de fichiers et des comptes de
  requêtes relevés dans le dépôt, pas des temps de chargement.
