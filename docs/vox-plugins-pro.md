# VOX LAB : VOX LEVEL, VOX CLEAN et VOX DOUBLER complétés

Suite de VOX TUNE (AE.11) : les trois autres plugins voix principaux gagnent les réglages qui leur manquaient et une fenêtre qui les montre. Tout est mesuré à travers le moteur dans Chromium (`tests/vox-plugins-pro-browser.mjs`).

## VOX LEVEL — chaîne vocale classique

- **Caractère Classique :** l'étage crêtes passe en FET (d'après le 1176), l'étage phrase en optique (d'après le LA-2A). C'est la chaîne vocale de référence, avec les caractères d'AE.07.
- **Attaque crêtes :** de 0,05 à 10 ms (2 ms par défaut, comme avant).
- **Fenêtre :** chaque vumètre de réduction indique son type d'étage, et le pied de la fenêtre décrit les temps réels.
- **Mesure :** après une phrase forte, le gain revient en 0,68 s en Clean et en 2,78 s en Classique (traîne optique).

## VOX CLEAN — bruit entre les phrases et écoute

- **Expandeur de bruit :** seuil Off par défaut (−90) ou de −90 à −30 dB, atténuation de 0 à 30 dB, expansion 1:2. Il baisse le souffle et le bruit de pièce entre les phrases sans toucher la phrase.
  - Mesuré : un bruit à −65 dBFS descend à −81 dBFS, la phrase reste identique à 0,0 dB près.
- **Écoute sifflantes :** on n'entend que ce que retire le de-esser, pour régler fréquence et seuil, comme sur les de-essers professionnels.
  - Mesuré : 7 kHz à −13 dB, 200 Hz à −43 dB.
- **Fenêtre :** un second vumètre montre la réduction de l'expandeur, et l'état affiche « ÉCOUTE DES SIFFLANTES ».

## VOX DOUBLER — vrais doubles (révision DSP 6)

- **Voices :** 1 à 4 vrais doubles. Chacun a son retard (+0, +3, +7, +12 ms), sa vitesse de modulation et sa place dans la stéréo. Avant, deux lignes seulement, et Voices ne changeait que leur gain.
- **Detune en cents :** c'est l'écart de hauteur crête de chaque double. Un retard modulé d(t) = D·sin(2πft) fait varier la hauteur jusqu'à 2πfD ; on fixe donc D = (2^(c/1200) − 1)/(2πf).
  - Mesuré : 20 ct demandés, +20,0 / −20,3 ct mesurés.
- **Coupe-bas et ton** sur les doubles seulement, comme sur un bus de doublage.
- **Fenêtre :** les doubles sont placés dans la stéréo, avec pour chacun son retard, ses cents et sa vitesse.
- **Compatibilité :** les sessions antérieures à la révision 6 gardent les deux lignes et leur loi (vérifié : 2 échos en révision 5). La fenêtre les décrit comme avant.

## Compatibilité

- **VOX LEVEL et VOX CLEAN :** les nouveaux réglages ont des valeurs par défaut qui reproduisent l'ancien traitement (Clean, 2 ms, expandeur Off, écoute Off). Les gains ajoutés valent 1.
- **Faces :** elles acceptent les hôtes sans les nouveaux réglages.
- **Automation :** les nouveaux réglages sont automatisables (une courbe sonne comme la même valeur réglée à la main, test `vox-plugins-pro-browser`). Les choix (caractère, écoute, nombre de voix) s’automatisent par paliers ; le nombre de voix déplace aussi le panoramique des voix. Seule l’atténuation du bruit (`gateRange`) reste un réglage fixe : elle façonne la courbe de l’expandeur.
