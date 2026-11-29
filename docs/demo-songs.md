# Démos : de vrais morceaux

Avant : 12 des 14 démos publiques faisaient 16 mesures (25 à 46 s), sans automation, et tournaient en boucle
parce que la lecture était en mode boucle. Seules « Trap » et « Trap Atlanta · sombre » étaient étendues, par
répétition de blocs de 4 mesures.

Maintenant chaque démo s'ouvre comme un morceau complet de 2 min 16 à 3 min 37, lu depuis l'intro, boucle désactivée.
Les fixtures de 16 mesures (`createBeatDemoSession`, `createVocalDemoSession`, `createGenreDemoSession`) ne changent pas :
elles restent la matière écrite. `dist/demo-song-composer.js` en fait un morceau en trois temps.

## 1. La forme (`arrangePublicDemoSong`)

| Démo | Mesures | Durée | Forme |
|---|---|---|---|
| Afro, Afro VOX | 88 | 3:16 | intro 8 · couplet A 16 · refrain 8 · couplet B 16 · refrain 8 · pont 8 · refrain final 16 · outro 8 |
| R&B, R&B VOX | 76 | 3:37 | intro 4 · couplet A 16 · refrain 8 · couplet B 16 · refrain 8 · pont 8 · refrain final 12 · outro 4 |
| Trap, Trap VOX | 96 | 2:47 | intro 8 · couplet A 16 · refrain 8 · couplet B 16 · refrain 8 · break 8 · couplet final 16 · refrain final 12 · outro 4 |
| Rock | 88 | 2:48 | intro 8 · couplet 16 · refrain 8 · couplet 16 · refrain 8 · pont (solo) 8 · refrain final 16 · outro 8 |
| Pop | 84 | 3:00 | intro 4 · couplet 16 · refrain 8 · couplet 16 · refrain 8 · pont 8 · refrain final 16 · outro 8 |
| Rumba | 88 | 3:27 | intro 8 · couplet 16 · refrain 8 · couplet 16 · refrain 8 · sebene 16 · refrain final 8 · outro 8 |
| Drill, Trap Atlanta · aérienne | 104 | 2:56 / 2:51 | intro 8 · couplet A 16 · refrain 8 · couplet B 16 · break 8 · refrain 8 · couplet C 16 · refrain final 16 · outro 8 |
| Trap Atlanta · sombre | 112 | 3:12 | forme existante, enrichie par les étapes 2 et 3 |
| Rage | 88 | 2:16 | intro 8 · couplet 16 · refrain 16 · couplet 16 · break 8 · refrain final 16 · outro 8 |
| Funk brésilien | 80 | 2:28 | intro 8 · couplet 16 · refrain 8 · couplet 16 · break 8 · refrain final 16 · outro 8 |

Dans les démos à voix humaines, les deux couplets écrits alternent à l'intérieur d'un couplet (A B A B, puis B A B A) :
un couplet de 16 mesures est fait de deux phrases de 8 mesures. Les prises vocales suivent. Aucune prise n'est
inventée : les reprises portent la mention « reprise de prise existante ».

## 2. Ce qui est composé

- **Entrées et sorties** : batterie et basse entrent après 4 mesures d'intro, une couche mélodique attend la
  deuxième moitié du premier couplet, la batterie quitte la fin de l'outro, personne ne chante sur l'intro ni la fin.
- **Batterie** : un fill mène à chaque refrain (toms puis caisse claire en crescendo ; roulement de charleston qui
  accélère en trap, drill et rage), la grosse caisse se tait juste avant, une cymbale ouvre le refrain, le charleston
  varie une phrase sur deux, un fill léger ferme chaque phrase de 8 mesures.
- **Basse** : une montée vers la fondamentale à chaque fin de phrase, avec l'octave avant un refrain.
- **Mélodies** : une phrase sur deux est une réponse (dernière mesure à l'octave, ou aérée avec une note tenue ;
  accords renversés dans la deuxième moitié). Le dernier refrain double le thème à l'octave.
- **Voix synthétiques** : la réponse entre plus tard et respire ; au deuxième couplet la voix laisse la première mesure au groupe.
- **Intro et fin** : une partie mélodique muette dans l'intro écrite y joue sa phrase de refrain, plus doucement ; une section restée presque vide reçoit un rappel du refrain.
- **Fin écrite** : l'accord de tonique tenu sur la dernière mesure.
- **Pop** n'avait pas de basse : une ligne est composée à partir des accords du piano (fondamentale de chaque
  mesure, contretemps, quinte de passage).

## 3. Production (`producePublicDemoSong`)

Un plugin signature par rôle, selon le style :

| Style | Bus batterie | Basse | Accords | Thème |
|---|---|---|---|---|
| Trap, drill | FORGE PUNCH | FORGE HEAT | FORGE TREMOR | FORGE SHARDS |
| Rage | FORGE PUNCH | FORGE HEAT | FORGE FLANGE | FORGE CRUSH |
| Funk brésilien | FORGE PUNCH | FORGE HEAT | FORGE CRUSH | RELAY |
| Afro | FORGE PUNCH | FORGE LOW | SWAY | RELAY |
| R&B | HARDI TAPE | FORGE LOW | ORBIT | FORGE LOFI |
| Rock | FORGE PUNCH | FORGE HEAT | ORBIT | SLAP |
| Pop | FORGE PUNCH | FORGE LOW | ORBIT | FORGE SHARDS |
| Rumba | FORGE PUNCH | FORGE LOW | SWAY | SLAP |

Automation écrite (mode Read), visible et modifiable :

- bus musique, SCULPT : le filtre s'ouvre pendant l'intro, se referme sur le pont ou le break, se ferme sur l'outro ;
- bus batterie, SCULPT : le grave est filtré pendant la mesure qui précède chaque refrain ;
- thème, ECHO : l'écho s'ouvre sur la dernière mesure de chaque phrase de 8 mesures ;
- nappe ou accords, AURA : la réverbe s'ouvre sur le pont et l'outro ;
- bus musique, volume : là où la grosse caisse et la basse se taisent (intro, break, fin), le bus remonte de 5 à 10 dB puis revient, comme un fader qu'on accompagne ; l'intro de Rage passe ainsi de −37 à −28 dBFS RMS ;
- les quatre bus : fondu de sortie sur les deux dernières mesures.

Chaque démo utilise ainsi 11 à 17 plugins différents et 7 ou 8 courbes d'automation.

## Mesures (rendu complet dans Chromium)

| Démo | Crête | Intro | Couplet | Refrain | Pont / break | Outro |
|---|---|---|---|---|---|---|
| Afro VOX | −2,7 dBFS | −25,3 | −17,5 | −17,0 | −24,4 | −26,1 |
| Drill | −4,5 dBFS | −21,2 | −16,3 | −15,9 | −19,5 | −21,7 |
| Rock | −1,5 dBFS | −23,1 | −17,2 | −16,9 | −17,3 | −23,4 |

(niveaux RMS en dBFS par section ; la dernière mesure descend sous −45 dB, le dernier quart de mesure sous −80 dB.)

## Références consultées

Ardour et LMMS sont sous licence GPL : seuls leurs manuels ont été consultés, pour les comportements. Aucun code
ni aucun contenu de leurs projets de démonstration n'est repris.

- LMMS, manuel : l'éditeur de morceau porte les événements qui ne se répètent pas, l'éditeur Beat+Bassline les
  séquences répétées ; l'automation est une piste visible dans le morceau. https://docs.lmms.io/user-manual/production/jumping-right-in
- Ardour, manuel : plusieurs prises d'une même piste se rangent dans des playlists. https://manual.ardour.org/recording/the-recorder/

## Tests

`tests/demo-song-composer.test.mjs` : les 14 démos, forme, variations, fills avant chaque refrain, plugins et
automation dans les bornes des réglages, reprises vocales, déterminisme. `tests/beat-demos-browser.mjs` : ouverture,
lecture, enregistrement et réouverture des beats complets.
