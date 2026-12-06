# Fenêtres de plugin compactes (style plugin pro)

Les fenêtres de plugin (effets et instruments), le panneau CHAYAH Suite et les modules du rack Master suivent maintenant la logique des plugins du marché (FabFilter, UAD, Waves) : une barre fine, puis la face du plugin, et rien d'autre.

## Ce qui change

| Avant | Maintenant |
|---|---|
| Fenêtre fixe de 850 × 870 px, quel que soit le plugin | La fenêtre prend la largeur de sa face : SCULPT 420 × 377, VELVET 452 × 377, GLUE 766 × 701 ; les faces matérielles (VECTOR COMP, EXO SPACE…) 820 px |
| Bandeau « CHAYAH / STUDIO BUNDLE » + grand titre | Une ligne : nom · insert · piste |
| Deux lignes de commandes + « Réglage studio » avec un paragraphe d'explication | Une barre : piste, preset, ←/→, Actif, A/B, = Niveau, ↶/↷, ☰ Presets, Plus ; Réglage studio sur une ligne, sans texte |
| Bloc vitrine (catégorie, nom, sous-titre, plaque « WARLIKE · 0392 ») et cartes qui répètent les valeurs des boutons | Supprimés : la barre de titre nomme le plugin, les faces matérielles ont leur propre plaque |
| Mode d'emploi (« Glisse ↑↓… »), description, ligne de catégorie | Supprimés |
| Sections de boutons empilées sur toute la largeur | Sections côte à côte, boutons en blocs compacts (une rangée jusqu'à 4, deux au-delà) |
| Panneau CHAYAH Suite : ligne de marque, sous-titre, pied de carte, grands lanceurs | Nom, alimentation et premiers réglages ; lanceurs réduits à un bouton |
| Module du rack Master : en-tête, sous-titre, description (« undefined » pour certains) | Le module seul, à sa taille ; plus de description vide |

Les commandes ne disparaissent pas : presets personnels, racks, import/export restent dans « Mes presets et racks » et le menu « Plus ». Une taille choisie à la souris est conservée ; les tailles enregistrées par l'ancienne mise en page ne sont pas reprises (clé `plugin:compact:`).

## Fichiers

- `dist/plugin-compact.css` (chargé en dernier) : toute la mise en page compacte.
- `dist/app.js` : `fitPluginWindow` ajuste la largeur à l'ouverture (face matérielle 820 px, face à boutons à la largeur de sa rangée) et garde la fenêtre à l'écran ; description vide des modules Master corrigée.
- `dist/plugin-command-bar.js`, `dist/plugin-preset-browser.js` : ↶ / ↷ et « ☰ Presets » (libellés complets en infobulle et pour les lecteurs d'écran).

## Tests

Les tests navigateur des plugins passent (faces d'effets et d'instruments, fenêtres, souris sur les 122 plugins, rack Master, suites, thèmes). Ils tiennent compte de la plaque d'identité désormais masquée et de la nouvelle clé de géométrie.
