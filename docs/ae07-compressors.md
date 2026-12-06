# AE.07 — Caractères FET et optique des compresseurs

VECTOR COMP et HARDI VOCALCOMP gagnent un réglage **Caractère**. Le noyau commun (`compressor-dsp.js`) reste le même : aucun nouveau plugin n'est ajouté.

| Caractère | Inspiré de | Comportement |
|---|---|---|
| Clean (défaut) | — | La loi feedforward transparente existante, inchangée échantillon par échantillon. |
| FET | UREI / Universal Audio 1176 | Détection crête et knee plus dur. La release dépend du programme : 0,35 × Release après un transitoire, jusqu'à 2 × Release quand la compression dure. Le FET se comporte comme une résistance variable : il ajoute des harmoniques impaires, d'autant plus que la réduction est profonde (THD −81 dB à 3,5 dB de réduction, −48 dB à 12 dB, −31 dB à 30 dB). |
| Optique | Teletronix LA-2A (cellule T4) | Détection moyennée sur 10 ms et knee d'au moins 10 dB. Attaque fixe de 10 ms. Release en deux temps : environ 60 ms pour la première moitié, puis une traîne de 0,5 à 5 s selon la durée et la force de la compression. Comme sur l'original, Attack et Release ne s'appliquent pas. |

Ce sont des **modèles de comportement** construits à partir des caractéristiques publiées de ces appareils, pas des simulations de leurs circuits.

## Mesures (Chromium, vrai worklet, chemin du moteur)

Une salve à −6 dBFS, avec un seuil à −30 dB et un ratio de 4:1, produit environ 17 dB de réduction. Une sonde à −40 dBFS mesure ensuite la remontée du gain.

| Caractère | Moitié (salve courte / longue) | Retour à 1 dB (salve courte / longue) | THD à forte réduction |
|---|---|---|---|
| Clean | 0,13 s / 0,13 s | 0,52 s / 0,52 s | −104 dB |
| FET | 0,07 s / 0,23 s | 0,27 s / 0,78 s | −38 dB |
| Optique | 0,08 s / 0,09 s | 0,83 s / 3,27 s | −145 dB |

## Compatibilité

Le défaut est Clean, et ce mode n'est pas modifié. Les sessions et presets existants sonnent exactement comme avant : l'écart échantillon par échantillon avec l'ancien noyau est nul.

## Tests

- `tests/compressor-character.test.mjs` : release selon le programme, deux temps de l'optique, attaque fixe, harmoniques.
- `tests/compressor-character-browser.mjs` et le workflow `compressor-character.yml` : les mêmes mesures à travers le moteur.

Suite : AE.08 (`docs/ae08-bus-compressors.md`) ajoute les caractères VCA de bus et Vari-Mu, et les donne aussi à GLUE, CIRCUIT BUS et PRESS.
