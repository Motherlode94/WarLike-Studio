# AE.13 — Réponses impulsionnelles importées

EXO SPACE gagne un sixième **Type** : **Importée**. On charge un fichier audio (WAV, AIFF, FLAC, MP3…) qui contient la réponse impulsionnelle d'une vraie pièce, d'une réverbe matérielle ou d'une enceinte, et le plugin convolue le signal avec elle. Aucun nouveau plugin n'est ajouté.

## Utilisation

1. Ouvrir EXO SPACE (piste, mastering, ou instance supplémentaire du rack Master).
2. Banque **04 / RÉPONSE IMPORTÉE** : bouton **Importer une réponse impulsionnelle…**. Le type passe automatiquement sur Importée.
3. La ligne d'état affiche le nom, la durée et les canaux (`hall.wav · 2.40 s · stéréo`).

Réglages de la banque :

| Réglage | Plage | Effet |
|---|---|---|
| IR start | 0 à 1000 ms | Coupe le début de la réponse (retire un silence ou un clic d'amorce). |
| IR length | Entière ou 0,1 à 10 s | Raccourcit la queue. La fin coupée reçoit un fondu de 20 ms pour éviter un clic. |
| IR reverse | Off / On | Joue la réponse à l'envers (effet « reverse reverb »). |

Pre-delay, Damping et Mix s'appliquent aussi au type Importée. Decay et Width ne concernent que la réponse générée (Classique).

## Traitement de la réponse

- Rééchantillonnage linéaire vers la fréquence du contexte audio (un fichier à 48 kHz fonctionne dans un projet à 44,1 kHz).
- Mono, stéréo et 4 canaux (true stereo) sont acceptés ; au-delà, les deux premiers canaux sont gardés.
- Durée utile limitée à 10 s ; un fichier de plus de 30 s ou de plus de 50 Mo est refusé.
- La normalisation du ConvolverNode reste active : le niveau ne saute pas d'une IR à l'autre.
- Chaque moteur associe sa propre recherche de médias à son contexte audio : un export, qui travaille sur une copie des médias, ne change pas ce que joue la session.
- La queue des exports couvre la réponse importée (durée utile + pre-delay, 12 s au plus).
- La réponse préparée est mise en cache (fichier, start, length, reverse, fréquence) : bouger un autre réglage ne recalcule rien.

## Projets et compatibilité

- La réponse est stockée comme un média du projet (`irAssetId`, avec `irName` et `irInfo`). Elle est sauvegardée avec la session, localement comme dans le fichier `.warstudio`.
- Les IR sont des médias **optionnels** : si le fichier manque (projet copié sans ses médias), la sauvegarde n'est pas bloquée. Le plugin retombe sur la réponse Classique et l'état indique que le fichier est introuvable.
- Les anciens projets et presets n'ont pas les nouveaux réglages : ils prennent leur valeur par défaut (`control-compat.js`), et le type 0 reste identique au son d'origine, échantillon par échantillon.
- Les racks de mastering conservent les clés média (`MODULE_MEDIA_KEYS`).

## Tests

- `tests/ae13-convolution.test.mjs` : préparation (rééchantillonnage, coupe, fondu, inversion), description, liste des médias, compatibilité des réglages.
- `tests/ae13-convolution-browser.mjs` : rendu à travers le moteur avec une IR à deux impulsions (positions des échos, coupe, inversion), repli sans fichier, import dans l'interface, sauvegarde de la session avec l'IR, import sur une instance supplémentaire du rack, isolation export/session et longueur de la queue d'export.
- Workflow : `.github/workflows/ae13-convolution.yml`.
