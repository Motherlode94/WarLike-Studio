# Niveau de la voix enregistrée (révision DSP 10)

## Le problème

Le niveau automatique d'une prise calait la voix sur sa **crête** : l'échantillon le plus fort était amené à −6 dBFS. Une seule consonne forte (« p », « t ») ou un éclat de voix fixait donc le gain de toute la prise.

Résultat :
- la voix restait autour de −26 dB RMS, derrière une prod dont les instruments sont alignés sur le niveau nominal de la console depuis AE.04 ;
- les plugins voix (compresseurs, de-esser, VOX LEVEL, gate) restaient sous leurs seuils et ne faisaient presque rien. D'où l'impression que le son ne change pas avec ou sans plugin, et l'obligation de monter le fader de la voix.

## La correction

Comme un ingénieur qui règle le préampli, Studio règle maintenant la prise d'après son niveau **pendant le chant** :

1. La prise est découpée en fenêtres de 50 ms.
2. Seules les parties chantées comptent : les fenêtres à moins de 30 dB de la plus forte. Les silences et les respirations ne font plus baisser la mesure.
3. Ces parties sont amenées à **−18 dBFS RMS**, le 0 VU de la console, comme les instruments.
4. Les crêtes restent sous **−2 dBFS** : une consonne très forte limite le gain au lieu de faire saturer.

Exemple : sur une voix chantée à −28 dB RMS avec un « p » à −12 dBFS, l'ancienne règle donnait +6 dB, la nouvelle donne +10 dB (limitée par le « p »). Sans le « p », l'ancienne règle donnait +7 dB et la nouvelle donne exactement +10 dB.

Les plugins voix reçoivent ainsi un niveau pour lequel leurs réglages sont prévus, et la voix arrive devant la prod sans toucher au fader.

## Compatibilité

- **Toutes les sessions :** elles utilisent cette règle. À l'ouverture, une session plus ancienne voit ses prises réalignées, en gardant le gain ajouté à la main (`docs/one-engine.md`).
- **« Normaliser le clip » :** il reste une normalisation de crête explicite.
- **Désactiver le réglage :** c'est l'option « niveau automatique » de l'enregistrement. Le gain reste ensuite modifiable sur le clip.

## Tests

`tests/voice-level.test.mjs` vérifie :
- le niveau nominal atteint sur les parties chantées ;
- une consonne qui ne fait plus baisser la prise, avec le plafond de crête respecté ;
- une prise forte baissée, le silence laissé tel quel, et les limites.
