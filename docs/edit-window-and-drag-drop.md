# Fenêtre Édition et glisser-déposer — 0.15.17

Audit de Studio face à Pro Tools et FL Studio. Les comportements ci-dessous reprennent ce que décrivent
les manuels des deux références ; le code, les noms et l'interface sont ceux de Studio.

## Sources consultées

- FL Studio, manuel en ligne, *Browser* : glisser un élément sur une cible compatible le charge ; instruments sur un Channel, effets sur une piste du Mixer ou un slot FX, samples sur la Playlist.
  https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/browser.htm
- FL Studio, manuel en ligne, *Toolbar Panels* : survoler un bouton de fenêtre pendant un glisser amène cette fenêtre au premier plan.
  https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/toolbar_panels.htm
- Pro Tools, aide, *Importing and Exporting Audio and MIDI › Drag and Drop* : déposer sur une piste compatible place l'élément au point de dépôt ; déposer dans l'espace vide, ou avec Maj n'importe où, crée de nouvelles pistes.
  https://apps.avid.com/proToolsFirstHelp/version12.0/enu/Pro%20Tools%20First%20Help/sess7.import.17.09.html
- Pro Tools, aide, *Plug-In Inserts › Dragging and Dropping Plug-In Settings Files* : déposer sur un Insert de la fenêtre Mix ou Edit insère le plug-in.
  https://apps.avid.com/proToolsFirstHelp/version12.0/enu/Pro%20Tools%20First%20Help/plugs1.plugins.40.41.html

## Glisser-déposer (`dist/drag-drop.js`)

| On glisse | On dépose sur | Résultat |
|---|---|---|
| Un effet (onglet SONS) | une piste, une tranche du mixeur | premier insert libre, la fenêtre du plugin s'ouvre |
| Un effet | un insert précis | cet insert (remplace s'il est occupé) |
| Un instrument (onglet SONS) | une piste instrument | change le son, les notes sont conservées |
| Un instrument | l'espace vide sous les pistes | nouvelle piste |
| Un clip de « Clips de la session » | une piste compatible | copie du clip à la mesure sous le pointeur (aimantée à la grille) |
| Un clip de la liste | l'espace vide | nouvelle piste du même type avec ce clip |
| Un insert (mixeur) | un autre insert de la piste | déplace, ou échange si l'insert est occupé |
| Un insert | une autre piste ou un de ses inserts | déplace avec ses réglages ; **Alt** copie |
| Des fichiers audio avec **Maj** | n'importe où dans Édition | nouvelles pistes (sans Maj : sur la piste visée, comme avant) |

Pendant le glisser, un bandeau en bas d'écran annonce ce que fera le dépôt, la cible est entourée en vert
(en pointillés rouges si le dépôt est refusé, avec la raison) et un trait jaune marque la mesure d'arrivée d'un clip.
Garder le glisser une demi-seconde sur l'onglet **Édition** ou **Mix** affiche cette fenêtre.
Refus : effet sur le Master (il se règle dans le Master Rack), piste gelée, instrument sur piste audio ou bus,
batterie ↔ instrument mélodique, clip audio sur piste de notes et inversement. Chaque dépôt s'annule en un Ctrl+Z.

## Fenêtre Édition (`dist/view-options.js`)

- **Hauteur des pistes** (menu Affichage, Ctrl+↑ / Ctrl+↓) : Micro 28 px, Petite 50, Moyenne 78, Standard, Jumbo 172.
- **Défilement** (menu Affichage) : Aucun, Page (par défaut), Continu. Un geste de la souris ou de la molette suspend le suivi un court instant.
- **Zoom** : Ctrl+molette ou Alt+molette autour du pointeur, Ctrl+[ et Ctrl+] ; les boutons − / + gardent le centre de l'écran.
- **Muter un clip** : Ctrl+M, menu Édition › Clip, clic droit sur le clip. Le clip reste en place, grisé et hachuré ; la lecture et l'export l'ignorent.
- Profil FL : sur les pistes audio, M et S gardent leur taille ; Supprimer passe par le clic droit.

## Session (deuxième passe)

- **Solo Safe** (`studio-model.js`) : Ctrl+clic sur un bouton Solo, ou clic droit sur la piste. La piste et les bus qu'elle alimente restent audibles quand une autre piste est en solo ; le bouton S devient gris.
- **Fichiers MIDI** (`dist/midi-file.js`) : Fichier › Import / Export › Exporter MIDI écrit un fichier format 1 (480 PPQ) avec le tempo, les changements de tempo et de mesure, les marqueurs, une piste par piste instrument et la batterie sur le canal 10 en notes General MIDI. Importer MIDI, ou glisser un `.mid` dans Édition, crée une piste par piste du fichier ; un fichier à une seule piste déposé sur une piste instrument s'y place à la mesure du dépôt. Une session vide reprend le tempo et la mesure du fichier.
- **Enregistrement en boucle** (`dist/loop-record.js`) : Configuration › Enregistrement en boucle, ou Alt+L ; le bouton d'enregistrement porte alors un ⟳. Avec une boucle définie, la lecture tourne sans s'arrêter, la capture est continue et chaque passage devient une prise calée sur le début de la boucle. Le dernier passage complet reste sur la piste, les autres sont dans les prises. Un dernier passage de moins de 0,75 s est ignoré.
- **Glisser un preset** : un preset d'effet déposé sur une piste ou un insert insère l'effet avec ce réglage ; un preset d'instrument déposé sur une piste charge le son (et change d'instrument si besoin), dans l'espace vide il crée la piste.
- **Glisser vers le Channel Rack** (profil FL) : garder un son une demi-seconde sur le bouton Channel Rack ouvre le rack ; déposé sur un canal il remplace son instrument, ailleurs dans le rack il ajoute un canal au pattern.

## Analyse d'une prod ou d'un beat (`dist/key-detect.js`, `dist/tempo-tools.js`)

Clic droit sur un clip audio › « Analyser : tempo, tonalité, accords… » (aussi dans Édition › Clip).

- **Tempo** : le détecteur existant, avec les valeurs moitié et double.
- **Tonalité** : chromagramme comparé aux profils de Krumhansl-Kessler ; entre une tonalité et sa relative (ou son homonyme), c'est l'accord de départ et de retour qui tranche. Un bouton l'applique à la session.
- **Accords** : un par mesure, triades majeures et mineures, la basse pesant sur le choix de la fondamentale ; la grille peut se lire au tempo détecté, à la moitié ou au double. Un bouton pose les accords en marqueurs sur la règle.
- Avant la lecture, les coups de batterie sont séparés des notes tenues (filtrage médian) et les harmoniques pèsent moins que les fondamentales.
- **Fiabilité** : mesurée sur les démos de Studio, la lecture est juste sur Drill (Fa mineur) et Afro VOX (Ré majeur, Ré · Sim · Sol · La), fausse sur Rock (guitares saturées, batterie forte). Dans ce cas la netteté des accords et la confiance sont basses, et la fenêtre affiche « Lecture incertaine ». Les accords enrichis sont ramenés à leur triade.

## Tempo et mesure variables (`dist/tempo-map.js`)

Configuration › Tempo et mesure, ou un clic sur un drapeau de la règle. `project.bpm` reste le tempo de départ ;
`project.tempoMap` liste les changements `[{bar,bpm}]` et `project.meterMap` les mesures `[{bar,numerator,denominator}]`.
Les positions sont stockées comme celles des clips. Une session sans ces listes se comporte exactement comme avant.

- **Lecture** : à chaque changement, le moteur garde l'instant audio du pas et recale son origine sur le nouveau tempo ; l'automation est reprogrammée à partir de ce point. Le compteur, le temps écoulé et le tempo affiché suivent la carte.
- **Export** : le rendu hors ligne place chaque pas à l'instant donné par la carte ; l'automation est posée segment par segment.
- **Audio** : un clip audio garde sa durée réelle. Sa longueur en mesures est recalculée à chaque modification de la carte, à l'import et à l'enregistrement.
- **Mesure** : elle change le décompte des mesures, la règle, les lignes de mesure des pistes, la grille « Mesure », le métronome (temps fort au début de chaque mesure, clic à la croche en x/8) et le compteur. Les clips et les notes ne bougent pas.

Limites : les effets synchronisés au tempo (délai, trémolo) et le décompte d'enregistrement suivent le tempo de départ ;
les messages qui citent une mesure (« mesure 13 ») comptent encore en 4/4 ; le Piano Roll et le Channel Rack restent en pas de double croche.

## Tests

Règles : `tests/view-options.test.mjs`, `tests/drag-drop.test.mjs`, `tests/midi-file.test.mjs`, `tests/loop-record.test.mjs`, `tests/tempo-map.test.mjs`.
Chromium : `tests/view-options-browser.mjs`, `tests/drag-drop-browser.mjs` (vrais glissers à la souris), `tests/midi-solo-browser.mjs`,
`tests/loop-record-browser.mjs` (capture réelle sur deux passages et demi), `tests/tempo-map-browser.mjs` (instants des coups en lecture et dans le rendu).

## Déplacer un clip sans le décaler

- **Changer de piste garde le temps.** Quand un clip est glissé vers une autre piste, la dérive latérale de la main
  (moins de 28 px) est ignorée : le clip atterrit exactement à sa position d'origine, sans même être recalé sur la
  grille. Un vrai mouvement horizontal reste pris en compte. **Maj** verrouille le temps quelle que soit la distance.
- Le clip suit le pointeur sur la piste visée et une étiquette indique la piste, la position et l'écart en ms
  (ou « temps verrouillé »).
- **Slip aimanté** : sans grille, le début ou la fin du clip accroche les bords des clips voisins, le curseur de
  lecture et le début de session (8 px). **Ctrl** déplace librement.
- **Nudge** (← / →) : Slip 10 ms, Maj 100 ms, Alt 1 ms ; Grid un pas de grille, Maj une mesure, Alt 10 ms.

## Presets mesurés (voix et master)

Les presets marqués « MESURÉ » sont calés sur le son réel au moment où on les applique (`dist/real-presets.js`) :

- **Voix** : la voix brute est mesurée, le seuil du compresseur et des dé-esseurs se place par rapport à son niveau,
  le gain de rattrapage compense ce que le compresseur retire, puis le dernier étage ramène la chaîne au niveau de la
  voix brute. Le message annonce ce qui a changé (présence, air, dynamique) et l'écart de niveau s'il en reste un.
- **Master** : le passage le plus fort est mesuré, puis le gain et le limiteur sont réglés pour atteindre la cible
  LUFS du preset ; le message donne le niveau mesuré et la crête vraie obtenus.

### Ce que le mix d'une vraie session a corrigé (AMA SOUL)

- **VOX LEVEL** baissait la voix de 4 à 16 dB sans rien rendre. Il restitue maintenant sa réduction moyenne
  (suiveur de six secondes) : il égalise sans baisser.
- **Tone match** (`dist/vocal-tone.js`) : les presets voix mesurés commencent par un égaliseur six bandes réglé
  d'après le spectre FFT de la prise, vers une cible de voix lead équilibrée, en deux passes. Les graves ne sont
  jamais relevés de plus de 3 à 4 dB. Sans objet pour l'effet Téléphone.
- Les statistiques de bande passent par une FFT : les filtres simples d'avant faisaient lire +0,1 dB pour un
  plateau de +6 dB.

## Réglage studio dans le plugin

Dans la fenêtre des plugins VECTOR EQ, VECTOR COMP, CIRCUIT BUS, GLUE, VOX LEVEL, VOX AIR EQ, SIBIL et VOX CLEAN,
la barre **RÉGLAGE STUDIO** propose des presets par type de source et par genre (`dist/plugin-studio-setting.js`) :
voix lead Pop, Afro / Amapiano, R&B / Soul, Rap / Trap, Drill, Rock, Gospel, chœurs, ad-libs, voix parlée.

Un preset est un caractère (dureté et vitesse de compression, inclinaison du timbre), pas une liste de valeurs :
« Mesurer la piste et régler » rend le son qui arrive au plugin, puis place le seuil sous les crêtes mesurées,
règle l'égalisation d'après le spectre, cale le dé-esseur sur les sifflantes mesurées et rend le niveau en sortie.

Le preset de chaîne **CHAÎNE STUDIO · LEAD** monte en plus le routage : bus voix, retours partagés plate, slap,
délai et compression parallèle (`dist/vocal-studio.js`), avec des départs calés pour placer chaque retour à une
distance connue sous la voix.

## Voir et entendre pendant l'enregistrement

`dist/record-monitor.js` : pendant toute la prise, un panneau affiche le niveau d'entrée (RMS, crête, crête
retenue, avec un diagnostic : bon niveau, faible, sature, aucun signal), le spectre du micro de 40 Hz à 16 kHz et
la forme d'onde qui défile ; la prise se dessine aussi en rouge sur sa piste. Le **retour micro** est un bouton
RETOUR à côté du bouton d'enregistrement, et dans le panneau avec son niveau (−36 à −6 dB) : il s'active avant la
prise ou pendant, sans passer par les réglages.

## Suppression du bruit (FORGE CLEAN)

Mesuré sur une voix de synthèse (syllabes, pauses, note tenue 4,5 s) dans un bruit stationnaire 20 dB sous la voix
(`tests/forge-clean-dsp.test.mjs`), réduction réglée à 18 dB :

| | avant | après |
|---|---|---|
| note tenue, écart à la voix propre | 10,5 dB | 20,2 dB |
| niveau de la note après 4 s | −3,4 dB | −0,4 dB |
| réduction 3 s après un silence numérique | 0 dB | 18 dB |
| fluctuation du résidu dans les pauses | 0,8 dB | 0,4 dB |

- Le plancher de bruit est le minimum glissant sur quatre secondes (il ne grimpe plus dans une note tenue) et
  une harmonique ne peut pas entrer dans le profil de bruit.
- Le silence numérique (pas de clip sous le curseur) n'est plus appris comme bruit : avant, il mettait le
  plancher à zéro et la réduction ne faisait plus rien ensuite.
- Gain « decision-directed » et détection de présence de la voix : les pauses atteignent toute la réduction
  demandée, sans résidu qui gazouille.
- FORGE CLEAN et HUSH ont le **Réglage studio** : ils se règlent d'après le bruit mesuré entre les phrases.

## Tonalité du correcteur, chaînes doublées, panneau d'enregistrement

- **VOX TUNE et FORGE TUNE** ont un bouton « Détecter la tonalité de la prod » : l'instrumental de la session (le plus
  long clip audio d'une autre piste) est analysé depuis sa première mesure, Key et Scale du correcteur et la tonalité
  de la session sont réglés dessus. Le message donne aussi la tonalité relative et signale une lecture incertaine.
- **Ajouter un template** dont la chaîne est déjà sur la piste est refusé avec la raison : il doublait chaque étage.
- Le **panneau d'enregistrement** se déplace par son titre ; sa place est mémorisée.

## Clips en double

`dist/duplicate-clips.js` repère le même audio joué sur deux pistes au même moment : copie exacte (les mêmes
échantillons alignés, même à travers des découpes différentes) ou copie décalée de moins de 300 ms. Une autre prise
n'est pas un doublon. Les copies sont hachurées sur la timeline avec une étiquette, annoncées une fois quand elles
apparaissent, et listées dans Clip › Clips en double…, d'où on peut les muter (annulable). La piste « copie » est
la plus faible au fader, sinon celle qui a le moins de matière propre, sinon la plus basse.

## Fluidité à la lecture

Chaque clip avait son `<canvas>` dessiné, et un canvas dessiné est une couche graphique à part entière : une démo
en morceau complet (176 clips) donnait environ 400 couches, la fenêtre Édition saccadait à la lecture et la
mémoire graphique pouvait saturer. Les aperçus sont maintenant dessinés une fois hors écran, mis en cache par
contenu et affichés comme images (27 couches). `tests/timeline-layers-browser.mjs` garde ce point.
