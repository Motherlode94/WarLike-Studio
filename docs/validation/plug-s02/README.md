# PLUG-S.02 — Automation des instruments

Avant ce lot, aucun des 392 réglages des 54 instruments n'était automatisable : `automationTarget` excluait explicitement `instrument.*`.

- 382 réglages sur 392 ont maintenant une piste d'automation (`instrument:<réglage>`). Les 10 restants sont des choix (forme d'onde, mode, kit, réglages d'arpège) qui restent manuels.
- Les voix d'instrument sont construites à chaque note : la piste est lue au début de chaque note ou frappe de batterie (`instrumentParamsAt`), comme l'échantillonnage note-on des synthés matériels. C'est vrai pour la lecture, l'export et le jeu en direct pendant la lecture.
- Touch, Latch et Write écrivent depuis les boutons de la fenêtre d'instrument. Pendant que la main tient le bouton, la note suit la main, pas la courbe.
- Le réglage enregistré de l'instrument n'est jamais modifié par la lecture d'une courbe.

Preuves :
- `tests/instrument-automation.test.mjs`.
- `tests/studio-alignment-browser.mjs` (Chromium, Web Audio réel) : sur 14 instruments de toutes les familles, une courbe change les notes exportées après son mouvement et rien avant (`pcm-instrument-automation.json`).

Constat annexe, non traité ici : le réglage Brightness de PLUCK n'a aucun effet à 48 kHz (le poids du filtre est toujours plafonné à 0,48).
