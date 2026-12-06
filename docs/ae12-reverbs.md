# AE.12 — Réverbérations algorithmiques

AURA et EXO SPACE gagnent un réglage **Type** : Classique, Salle, Chambre, Plaque ou Ressort. Aucun nouveau plugin n'est ajouté.

Jusqu'ici, ces deux réverbes convoluaient une réponse fixe : un bruit qui décroît, identique à toutes les fréquences, sans premières réflexions ni montée en densité. Les quatre nouveaux types simulent la façon dont chaque espace ou appareil produit sa réverbération. Ils tournent dans un AudioWorklet (`reverb-dsp.js`).

| Type | Inspiré de | Ce qui est simulé |
|---|---|---|
| Classique (défaut) | — | La convolution d'origine du plugin, inchangée. |
| Salle | Grande salle | Premières réflexions espacées et larges, puis un réseau de retards en boucle (8 lignes, matrice de Householder, un passe-tout dans chaque boucle). Les graves durent plus longtemps que les aigus. Quatre lignes sont modulées lentement : la queue ne sonne pas métallique et une note tenue n'excite pas de résonance isolée. |
| Chambre | Chambre d'écho | Premières réflexions denses, lignes moyennes, aigus amortis modérément. |
| Plaque | Plaque d'acier (type EMT 140) | Aucune première réflexion. Densité immédiate grâce à une forte diffusion d'entrée et des lignes courtes. Son brillant, décroissance presque égale à toutes les fréquences. |
| Ressort | Ressorts (type Accutronics, Fender) | Deux ressorts de longueurs différentes. Une chaîne de passe-tout étirés rend la propagation dispersive : les graves arrivent après les aigus, c'est le « chirp » du ressort. Il s'y ajoute le temps de transit et une bande passante limitée d'environ 150 Hz à 4,5 kHz. |

Ce sont des **modèles de comportement**, pas des simulations physiques d'un appareil précis.

- **Decay :** c'est le RT60 dans le médium, autour de 1 kHz. Les graves (sous 300 Hz) et les aigus (au-dessus de 3 kHz) suivent les rapports propres à chaque type.
- **Width d'EXO SPACE :** il n'agit que sur la convolution Classique.
- **Damping d'EXO SPACE et Tone d'AURA :** ils s'appliquent à tous les types.

## Mesures

À travers le moteur (Chromium), Decay réglé à 1,8 s, sur AURA et EXO SPACE :

| Type | RT60 à 250 Hz | à 1 kHz | à 4 kHz | Niveau vs Classique | Corrélation G/D |
|---|---|---|---|---|---|
| Salle | 2,20 s | 1,79 s | 1,16 s | 0,0 à +0,1 dB | −0,11 |
| Chambre | 2,00 s | 1,78 s | 1,42 s | 0,0 à +0,3 dB | −0,07 |
| Plaque | 1,91 s | 1,79 s | 1,59 s | 0,0 à +0,4 dB | 0,05 |
| Ressort | 1,66 s | 1,77 s | 1,11 s | +0,1 à +0,3 dB | −0,02 |

Sur le DSP seul (`tests/ae12-reverbs.test.mjs`) :
- **Densité :** la plaque est dense dès 10 à 30 ms. Dans la salle, les premières réflexions restent distinctes, puis la queue devient dense à 200 ms.
- **Ressort :** 300 Hz arrive environ 8 ms après 3 kHz.
- **Stabilité :** aucun type n'explose, même avec un Decay de 12 s et un signal fort, et chaque queue s'éteint.
- **Niveau selon le Decay :** comme la convolution normalisée, il ne grimpe pas. Il reste à ±2 dB entre 0,5 et 6 s.
- **Notes tenues :** avec un Decay de 6 s, une sinusoïde tenue reste à moins de +18 dB du niveau du bruit. La convolution Classique est à environ +6 dB. Un réseau de retards a par nature plus de modes que du bruit pur. Les passe-tout dans les boucles et la modulation ont ramené cet écart de +25 à environ +15 dB.

## Compatibilité

- Classique est le défaut, et son chemin n'est pas modifié : l'écart mesuré échantillon par échantillon est nul sur AURA et EXO SPACE.
- Aucun AudioWorklet n'est créé tant que le type reste Classique.
- Quand un autre type est choisi, la convolution libère sa réponse impulsionnelle.
- Le niveau de chaque type est calé sur le Classique du même plugin au niveau nominal (`REVERB_LEVEL_DB`). Les deux convolutions ne sont pas au même niveau.
- `aura.type` et `exospace.type` sont listés dans `control-compat.js`. Les racks, projets et instantanés enregistrés avant restent valides.
- Le Type n'est pas automatisable. C'est un choix de réglage, pas un paramètre de jeu.

## Coût

Environ 3 % d'un cœur par instance (mesure Node), et rien en mode Classique.

## Tests

- `tests/ae12-reverbs.test.mjs`
- `tests/ae12-reverbs-browser.mjs`, avec le workflow `ae12-reverbs.yml`

Prochaine étape : AE.13, la convolution.
