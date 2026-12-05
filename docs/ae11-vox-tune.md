# AE.11 — VOX TUNE : correction de hauteur complète

VOX TUNE est le correcteur de hauteur de VOX LAB. Il reprend l'organisation d'un correcteur professionnel, sous l'identité WarLike : ni le logo ni la marque d'un autre éditeur.

## Réglages (tous automatisables, enregistrés dans le projet)

| Réglage | Plage | Défaut | Effet |
|---|---|---|---|
| Tessiture | Large, Soprano, Alto / Ténor, Grave | Large | Bornes de recherche du détecteur YIN : 65 Hz – 1 kHz, 175 Hz – 1 kHz, 100 – 700 Hz, 65 – 350 Hz. |
| Tonalité, gamme | 12 tonalités ; mineure, majeure, chromatique | La mineur | Notes cibles. |
| Notes | masque de 12 notes | Gamme | Clavier de deux octaves. Un clic active ou retire une note dans toutes les octaves. « Revenir à la gamme » reprend les notes de la tonalité. |
| Diapason | La 415 à 466 Hz | 440 Hz | Grille des notes cibles (432, 442…). |
| Retune Speed | 0 à 250 ms | 35 ms | Temps de ralliement à la note. 0 donne un effet robotique. |
| Humanize | 0 à 100 | 0 | Une note tenue plus de 120 ms est corrigée jusqu'à cinq fois plus lentement, au maximum vers 600 ms. Les attaques restent corrigées à la vitesse choisie, le corps de la note garde son mouvement. |
| Flex Tune | 0 à 100 | 0 | Un écart inférieur à la fenêtre (jusqu'à ±50 cents à 100) n'est corrigé qu'en partie, d'autant moins qu'il est proche de la note. Les inflexions expressives passent ; les fausses notes franches restent corrigées. |
| Correction, Mix | 0 à 100 % | 100 % | Comme avant. |

Les sessions existantes gardent exactement leur son : avec les valeurs par défaut, le traitement est identique au précédent, échantillon par échantillon (vérifié contre l'ancien noyau).

## Fenêtre

- **En-tête :** tessiture, tonalité et gamme, diapason.
- **Graphe de hauteur sur 4 secondes :** hauteur chantée (trait clair) et hauteur corrigée (violet), à 50 mesures par seconde.
- **Indicateur d'écart à la note :** de −100 à +100 cents.
- **Lectures :** note chantée, note cible, correction appliquée.
- **Clavier Notes :** il montre la tonique et la note visée.
- **Colonne de droite :** grand bouton Retune Speed, puis Humanize, Flex Tune, Correction et Mix.

## AutoKey

**AutoKey · écouter** relève les notes chantées pendant la lecture, pondérées par leur durée. Après six secondes de voix, il compare ce relevé aux profils de Krumhansl-Kessler, comme `key-detect.js` le fait pour les clips. Une tonalité et sa relative (La mineur, Do majeur) ont les mêmes notes : la note tenue le plus longtemps, la tonique, départage les deux.

La tonalité trouvée est appliquée et peut être annulée. Le bouton déjà présent **Détecter la tonalité de la prod** reste disponible pour lire la tonalité de l'instrumental.

## Tests

- **`tests/vox-tune-pro.test.mjs` :** masque de notes, diapason, tessiture, Flex Tune, Humanize, AutoKey, identité avec les valeurs par défaut.
- **`tests/vox-tune-browser.mjs` (Chromium) :** une ligne chantée en La mineur, 20 cents trop haut, avec vibrato, jouée dans la session à travers le vrai AudioWorklet.
  - AutoKey passe de Do majeur à La mineur.
  - L'écart affiché est d'environ +20 cents.
  - Le graphe est dessiné.
  - Les menus et le clavier écrivent les paramètres de l'hôte.
  - L'instance du master et l'affichage mobile fonctionnent.

## Pas encore fait

- **Mode de latence (faible / haute qualité) :** il faudrait que la compensation connaisse le mode choisi.
- **MIDI Perform :** notes cibles jouées depuis une piste MIDI.
- **Formants :** la transposition granulaire ne les préserve pas encore.
