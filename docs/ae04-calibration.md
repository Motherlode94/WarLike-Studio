# AE.04 — Calibration à 0 VU des saturateurs

## Principe

En studio, chaque appareil est aligné sur le niveau nominal de la console (0 VU, soit −18 dBFS ici). Monter le Drive d'un préampli ou d'une bande change le **caractère** (harmoniques, compression douce), pas le **volume** d'un signal nominal.

Les saturateurs de Studio faisaient le contraire : la pente de leur courbe à petit signal valait k / tanh(k). COLOR, à son réglage par défaut, montait donc de 7,6 dB. Tout comparatif A/B favorisait le réglage le plus fort.

## Ce qui change (révision DSP 5)

`dist/analog-calibration.js` mesure le gain de la courbe du `WaveShaperNode` pour un sinus au niveau nominal (−18 dBFS RMS), composante continue retirée et gain placé avant la courbe compris. Un étage placé juste après la courbe ramène ce gain à 1.

Ce n'est pas la pente en zéro qui est utilisée : une courbe asymétrique, comme celle d'EMBER avec beaucoup de Character, peut être presque plate en zéro tout en laissant passer le signal nominal. La compensation est continue sur tous les réglages. Elle peut atténuer jusqu'à −30 dB, mais n'amplifie jamais plus de +12 dB. Le niveau de sortie et le mix restent ceux que l'utilisateur règle, et leur automation n'est pas touchée.

| Saturateur | Avant (bruit rose, défaut) | Après |
|---|---|---|
| COLOR | +7,6 dB | +0,1 dB |
| EMBER | +1,8 dB | −2,9 dB (sortie par défaut −2 dB, mix 50 %) |
| HARDI TAPE | +1,5 dB | −1,1 dB (sortie −1 dB) |
| CIRCUIT COLOR | −1,2 dB | −2,4 dB (sortie −1 dB, filtre de ton) |
| VOX WARM | +0,8 dB | −1,3 dB (sortie −1 dB) |

Les écarts restants viennent des réglages de sortie et de ton par défaut. Ces valeurs compensaient autrefois le gain du Drive ; elles sont désormais réglables librement sans fausser la comparaison.

La distorsion harmonique est inchangée : COLOR reste à −42,3 dB de THD à 1 kHz.

## Compatibilité

Les sessions antérieures à la révision 5 gardent leur niveau. L'audit AE.01 vérifie que COLOR reste à +7,6 dB en révision 4. Le graphe de ces sessions est identique : aucun étage n'est ajouté.

## Tests

- `tests/analog-calibration.test.mjs` : gain nominal et calibration sur les vraies courbes de VOX WARM, CIRCUIT COLOR et EMBER, bornes et continuité (EMBER à Character 0,92 puis 0,93), activation par révision.
- `tests/ae01-dsp-audit-browser.mjs` : sauts de niveau mesurés sur bruit rose, et contrôle de compatibilité en révision 4.
