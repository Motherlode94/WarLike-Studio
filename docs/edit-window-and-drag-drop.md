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

## Écarts relevés et non traités

Changements de tempo et de mesure en cours de morceau, enregistrement en boucle, Solo Safe, import / export de fichiers MIDI,
glisser d'un preset de la bibliothèque vers un insert, glisser d'un son de la bibliothèque vers le Channel Rack.

## Tests

`tests/view-options.test.mjs`, `tests/drag-drop.test.mjs` (règles), `tests/view-options-browser.mjs`,
`tests/drag-drop-browser.mjs` (Chromium, vrais glissers à la souris).
