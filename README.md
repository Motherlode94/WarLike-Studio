# WarLike Studio

Station de création musicale qui tourne entièrement dans le navigateur : instruments, effets, enregistrement, mixage, mastering et export WAV ou MP3, avec les processeurs de la CHAYAH Suite. Version **0.21.1**.

Tout l’audio est traité sur l’appareil. Les projets sont enregistrés dans le navigateur (IndexedDB) et peuvent être téléchargés en fichier portable `.chayah` ; la sauvegarde Studio Cloud est facultative.

- **Nouveautés et détail des fonctions** : [CHANGELOG.md](CHANGELOG.md)
- **Documentation par sujet** : [docs/](docs/)
- **Propriété et licences** : [PROPRIETARY.md](PROPRIETARY.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
- **Règles du dépôt** : [AGENTS.md](AGENTS.md)

## Démarrer en local

Il faut Node.js 22 ou plus récent et Python 3. Il n’y a aucune dépendance à installer.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Ouvrir ensuite http://127.0.0.1:8765/. Le micro demande `localhost` ou HTTPS, et l’autorisation du navigateur.

## Vérifier une modification

```sh
npm run check   # syntaxe des modules principaux
npm test        # tests Node (tests/*.test.mjs)
npm run build   # vérifie dist/ : syntaxe, imports, enregistrements audio
```

Les scénarios navigateur (`tests/*-browser.mjs`) pilotent Chromium avec Playwright contre le serveur local ci-dessus :

```sh
npm install --no-save playwright@1.56.1
npx playwright install chromium
node tests/browser-smoke.mjs
```

Chaque scénario doit être lancé par un workflow de `.github/workflows/` ; un test le vérifie.

## Organisation du dépôt

| Dossier | Contenu |
| --- | --- |
| `dist/` | L’application telle qu’elle est servie. Il n’y a pas d’étape de compilation : ces fichiers sont les sources. |
| `dist/samples/` | Enregistrements audio (instruments acoustiques, voix), vérifiés par `npm run build`. |
| `functions/` | Fonctions Cloudflare Pages : façade de même origine vers WarLike Server pour Studio Cloud. |
| `tests/` | Tests Node, scénarios navigateur et pages de banc d’essai. |
| `scripts/` | Vérification avant déploiement et préparation des échantillons. |
| `docs/` | Notes de conception, mesures DSP et validations. |

## Règles du code

- **Feuilles de style regroupées.** La page principale charge quatre feuilles : `dist/styles-core.css` et `dist/styles-faces.css` (paquets générés par `scripts/css-bundles.mjs` à partir des feuilles sources, qui restent dans `dist/`) autour des deux feuilles `design-system/`. Après avoir modifié une feuille source, relancer `node scripts/css-bundles.mjs` ; `npm run build` échoue si un paquet n'est plus à jour.
- **Un module, une URL.** Les fichiers locaux sont référencés sans suffixe `?v=` : un navigateur traite `./plugins.js` et `./plugins.js?v=1` comme deux modules distincts. La fraîcheur est assurée par `Cache-Control: no-cache` dans `dist/_headers`.
- **Content-Security-Policy.** `dist/_headers` n’autorise que nos scripts. Un script en ligne dans une page HTML doit être épinglé par son empreinte dans `script-src` (le test indique l’empreinte attendue) ou déplacé dans un fichier. Pas de gestionnaire en ligne (`onclick=…`), pas d’`eval`.
- **Pas de `catch` vide.** Pour ignorer une erreur, appeler `noteIgnored(error, 'module · contexte')` de `dist/ignored-errors.js`.
- **Texte inséré dans le HTML** : toujours passer par `esc()`. Les données d’un projet ouvert sont d’abord contrôlées par `dist/project-validation.js`.

## Déployer sur Cloudflare Pages

Le fichier `wrangler.jsonc` déclare le projet `warlike-studio`, le dossier `dist/` et la liaison de service `WARLIKE_APP` vers WarLike Server.

| Réglage Pages | Valeur |
| --- | --- |
| Nom du projet | `warlike-studio` |
| Branche de production | `main` |
| Framework preset | `None` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Variable de build | `NODE_VERSION=22` |

Les commits sur `main` sont déployés par l’intégration Git de Pages. Pour un déploiement manuel authentifié : `npm run deploy`. Aucun identifiant ni secret Cloudflare n’est présent dans le dépôt.

Les données locales sont propres à l’adresse du site : pour changer d’adresse, télécharger le projet puis l’ouvrir sur la nouvelle.
