# AE.18 — WAR Analog Console

Le mixeur gagne une vraie tranche de console. Chaque piste passe par la **WAR Analog Console** (`console-dsp.js`, AudioWorklet `console-worklet.js`), qui remplace le `StereoPannerNode` de Web Audio. Aucun nouveau plugin n'est ajouté.

La tranche fait deux choses : elle applique la bonne loi de panoramique, et elle peut ajouter la couleur d'une console analogique (optionnelle).

## Loi de panoramique (révision DSP 7)

Le `StereoPannerNode` ajoutait le canal gauche dans le canal droit quand on panoramiquait une piste stéréo à droite. Un signal stéréo corrélé gagnait donc **+6 dB** à fond à droite (audit AE.01, constat 9).

| Signal | Avant (révision ≤ 6) | AE.18 (révision 7) |
|---|---|---|
| Mono | Puissance constante (−3 dB au centre) | Identique |
| Stéréo, centre | Unité | Identique |
| Stéréo, à fond à droite | Droite +6 dB (gauche additionnée) | Droite à l'unité, gauche coupée |
| Stéréo, mi-course à gauche | Gauche +4,6 dB | Gauche à l'unité, droite −3 dB |

En stéréo, la console travaille en **balance**, comme une vraie table ou le mode « Balance » d'un DAW : le côté opposé est atténué (loi en cosinus) et rien n'est additionné.

- Le paramètre `pan` reste un AudioParam : l'automation et les réglages en direct fonctionnent comme avant.
- La tranche n'ajoute aucune latence.
- Les sends pré-fader prennent le signal après le pan, comme avant.

## Couleur de console

Le modèle et le drive se règlent sur la tranche **Master** du mixeur : bouton **Console · …**, qui ouvre le panneau WAR ANALOG CONSOLE. Le réglage vaut pour toutes les pistes de la session et il est sauvegardé avec elle (`project.console`).

| Modèle | Inspiré de | Comportement |
|---|---|---|
| Numérique (défaut) | — | Transparent : seul le pan agit. |
| Britannique | Console classe A à transformateurs | Son plus rond : surtout du 2ᵉ harmonique. Diaphonie −74 dB. |
| Américaine | Console à amplis discrets | Plus de mordant : surtout des harmoniques impairs. Diaphonie −70 dB. |
| VCA | Console à VCA | Propre, peu d'harmoniques, diaphonie la plus marquée (−62 dB). |

Ce sont des **modèles de comportement**, pas la copie d'une console précise.

- **Niveau :** le gain en petit signal vaut exactement 1, donc changer de modèle ne change pas le niveau. On mesure moins de 0,1 dB d'écart jusqu'à +12 dB de drive.
- **Harmoniques :** elles augmentent avec le niveau (0 VU = −18 dBFS) et avec le **Drive** (0 à +12 dB). Le drive pousse le signal dans l'électronique et le gain est compensé en sortie.
- **Continu :** les harmoniques paires sont filtrées de leur composante continue, il n'y a pas de dérive du continu.
- **Diaphonie :** elle est capacitive, filtrée passe-haut à 1 kHz. Elle est donc presque nulle dans le grave.
- **Changements :** les changements de modèle et de drive glissent en 20 ms, sans clic.
- **Bruit :** aucun bruit de fond n'est ajouté.

## Compatibilité

- Les sessions de révision 6 ou antérieure gardent le `StereoPannerNode` et leur loi : leurs mixages ne bougent pas.
- Si une telle session choisit une couleur de console, la tranche la remplace mais garde l'**ancienne loi** de pan. Seul le son de la couleur change.
- Les nouvelles sessions sont en révision 7.
- Les tranches internes (modules du rack Master, instances d'inserts) gardent le panner simple : elles ne panoramiquent jamais.

## Mesures

Mesuré à travers le moteur (Chromium, 48 kHz, piste stéréo à −18 dBFS, sinus de 1 kHz) :

- **Session révision 6, pan à droite :** droite **+6,02 dB**. C'est l'ancien comportement, conservé.
- **Session révision 7 :**
  - pan à droite : droite **0,00 dB**, gauche coupée ;
  - pan −0,5 : gauche 0,00 dB, droite **−3,01 dB** ;
  - écart avec l'ancien moteur : **0** au centre en stéréo, **5·10⁻¹⁰** pour une piste mono panoramiquée.
- **Automation du pan de 0 à 1 :** suivie par la tranche.

Harmoniques mesurées sur un sinus de 1 kHz (`tests/ae18-console.test.mjs`) :

| Modèle | H2 à 0 VU | H3 à 0 VU | H3 à −6 dBFS |
|---|---|---|---|
| Britannique | −51 dB | −80 dB | −56 dB |
| Américaine | −62 dB | −77 dB | −53 dB |
| VCA | −69 dB | −86 dB | −62 dB |

À 0 VU, le repliement (aliasing) d'un sinus de 7 kHz reste sous −100 dB.

## Tests

- `tests/ae18-console.test.mjs` :
  - lois de pan, dont la reproduction exacte de la loi Web Audio ;
  - niveau, harmoniques, continu, diaphonie, glissement sans clic, repliement.
- `tests/ae18-console-browser.mjs` :
  - lois à travers le moteur, sessions anciennes inchangées, mono et centre inchangés ;
  - automation, couleur dans une ancienne session ;
  - panneau du mixeur, sauvegarde avec la session.
- L'audit AE.01 retire le constat 9 de son registre.
- Workflow : `.github/workflows/ae18-console.yml`.
