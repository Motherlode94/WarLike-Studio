# AE.10 — Circuits de saturation analogiques

CIRCUIT COLOR, VOX WARM et HARDI TAPE gagnent un réglage **Circuit** : Classique, Lampe, Bande ou Transformateur. Aucun nouveau plugin n'est ajouté.

Jusqu'ici, ces trois plugins utilisaient une courbe fixe (WaveShaper). La sortie d'une telle courbe ne dépend que de l'échantillon présent. Elle ne peut donc pas reproduire ce qui fait le son d'un appareil analogique : la mémoire, la dépendance à la fréquence, ou la polarisation qui bouge avec le signal. Les trois nouveaux circuits tournent dans un AudioWorklet (`analog-circuit-dsp.js`), suréchantillonné 4× par son propre filtre polyphase (sinc fenêtré de Kaiser, 97 coefficients).

| Circuit | Inspiré de | Ce qui est simulé |
|---|---|---|
| Classique (défaut) | — | La courbe d'origine du plugin, inchangée. |
| Lampe | Étage triode | Courbe asymétrique, donc des harmoniques paires. Courant de grille : les crêtes fortes chargent le condensateur de liaison, ce qui déplace la polarisation pendant une centaine de millisecondes. Après un passage fort, la couleur change et le son se tasse, puis il revient. |
| Bande | Magnétophone | Pré-accentuation avant la couche magnétique et désaccentuation exacte après : les aigus saturent en premier. Boucle d'hystérésis : l'aimantation suit le champ avec retard, ce qui ajoute des harmoniques impaires. Bosse de tête de +2,5 dB vers 60 Hz. |
| Transformateur | Transformateur à noyau de fer | Le noyau sature sur le flux, c'est-à-dire l'intégrale de la tension. La distorsion est donc forte dans le grave et baisse d'environ 6 dB par octave au-dessus de 40 Hz. Elle est surtout impaire. |

Ce sont des **modèles de comportement**, pas des simulations du circuit d'un appareil précis. Le graphe des faces montre la partie statique du circuit. Le texte sous le graphe précise que le comportement dynamique et selon la fréquence n'y apparaît pas.

## Mesures

À travers le moteur (Chromium), sur les trois plugins :

| | Lampe | Bande | Transformateur |
|---|---|---|---|
| Niveau à −18 dBFS (calibré) | 0,0 dB | 0,0 dB | 0,0 dB |
| Latence | identique à la courbe d'origine (128 échantillons en 2×, 192 en 4×) | identique | identique |
| Mix 50 % : écart avec le mix 100 % | 0,0 dB (aucun filtrage en peigne) | 0,0 dB | 0,0 dB |
| THD, Drive 12 dB, 40 Hz à −12 dBFS | −9 dB | −20 dB | −23 à −25 dB |
| THD, Drive 12 dB, 1 kHz à −12 dBFS | −9 dB | −20 dB | −88 à −93 dB |

Sur le DSP seul (`tests/ae10-saturation-circuits.test.mjs`) :
- Repliement à 7 kHz, Drive 8 dB : en dessous de −98 dB.
- Lampe après une salve forte : la 2ᵉ harmonique et le niveau changent, puis reviennent en une seconde.
- Bande : 8 kHz est plus compressé que 500 Hz.

## Compatibilité

- Classique est le défaut, et son chemin n'est pas modifié. Une session sans réglage de circuit sonne exactement comme avant : l'écart mesuré est nul sur les trois plugins.
- Le circuit a la même latence que la courbe d'origine. Choisir un circuit ne change donc ni la compensation de latence ni l'alignement du signal sec.
- Le chemin des circuits est toujours calibré au niveau nominal (AE.04), quelle que soit la révision DSP de la session.
- Le réglage Circuit est listé dans `control-compat.js`. Les racks, projets et instantanés enregistrés avant lui restent valides.
- Le réglage s'automatise par paliers : le modèle, le chemin Classique et la calibration basculent ensemble. Repasser sur un circuit après Classique repart d'un état propre, donc rien d'antérieur n'est rejoué.

## Coût

Un canal suréchantillonné 4× coûte environ 3,5 % d'un cœur en temps réel (mesure Node). Le worklet ne calcule rien en mode Classique.

## Tests

- `tests/ae10-saturation-circuits.test.mjs`
- `tests/ae10-saturation-circuits-browser.mjs`, avec le workflow `ae10-saturation-circuits.yml`

Prochaine étape : AE.12, les réverbérations.
