# Règles du dépôt — WarLike Studio

## Ce dépôt

Une station de création musicale qui tourne entièrement dans le navigateur : instruments, effets, enregistrement, mixage, mastering et export WAV, avec les processeurs de la CHAYAH Suite. `dist/` contient l'application telle qu'elle est servie — il n'y a pas d'étape de compilation, ces fichiers sont les sources. `functions/` est une façade de même origine vers WarLike Server pour la sauvegarde Studio Cloud, facultative.

## Avant de proposer un changement

```sh
npm run check
npm test
npm run build
```

Un changement d'interface ou d'audio se vérifie aussi dans un navigateur (`tests/*-browser.mjs`, voir le README). Un nouveau scénario navigateur doit être lancé par un workflow : un test le vérifie.

## Interdit ici

- Faire sortir de l'appareil un son, un projet ou un enregistrement sans choix explicite de l'utilisateur : tout l'audio est traité sur place, Studio Cloud est facultatif (WL-LOCAL-001).
- Annoncer un instrument, un effet, une mesure ou une conformité (niveau sonore, latence, qualité) qui n'est pas réellement produit et mesuré ; les mesures DSP publiées dans `docs/` se refont, elles ne s'estiment pas (WL-HONEST-001).
- Ajouter un échantillon, un preset ou un code tiers sans en avoir les droits et sans ligne dans `THIRD_PARTY_NOTICES.md` ; présenter comme libre ce que `PROPRIETARY.md` réserve (WL-REPO-004).
- Casser l'ouverture d'un projet enregistré ou d'un fichier `.chayah` existant sans migration ; insérer les données d'un projet sans passer par `dist/project-validation.js` (WL-DATA-001).
- Référencer un module local avec un suffixe `?v=` : un module, une URL.
- Un `catch` vide : on appelle `noteIgnored(error, 'module · contexte')`.
- Insérer du texte dans le HTML sans `esc()`.
- Un script en ligne non épinglé par son empreinte, un `onclick="…"`, `eval`, ou un script d'un autre site : `dist/_headers` n'autorise que nos scripts (WL-WEB-004).
- Mettre un identifiant ou un secret Cloudflare dans le dépôt ; lancer `npm run deploy` sans demande du propriétaire.

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006). Un commit sur `main` est déployé automatiquement.

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README, le CHANGELOG et la version changent dans la même PR (WL-WORK-004).
