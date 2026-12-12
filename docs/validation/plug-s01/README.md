# PLUG-S.01 — Automation des effets qui n'en avaient pas

Avant ce lot, 21 effets n'avaient aucune piste d'automation : les 16 FORGE (PUNCH, BANDS, CRUSH, TREMOR, HEAT, SHARDS, RIDE, LOW, CLIP, CLEAN, LOFI, FLANGE, INFLATE, OTT, ALTER, TUNE), plus PHASE, RING, TILT EQ, NOTCH et SLAP. Seuls 232 réglages d'effets sur 430 étaient automatisables.

- `forgeBindings` (`dist/forge-audio.js`) relie chaque réglage FORGE aux AudioParams que pilote `syncForgeEffect`, avec la même conversion (dB, échelle logarithmique de Darkness, plafond de Nyquist).
- PHASE, RING, TILT EQ, NOTCH et SLAP sont reliés dans `dist/automation.js`, comme EMBER, ORBIT ou SWAY.
- Les réglages qui changent une courbe ou un mode (Style, Shape, Rate en division, Bits, Key/Scale), les filtres de crossover qui ne sont pas des AudioParams, et le Feedback de SLAP (son retour est débranché à 0) restent hors automation.

Preuves :
- `tests/effect-automation-coverage.test.mjs` : chaque piste proposée pilote au moins un AudioParam, et les conversions suivent le bouton.
- `tests/studio-alignment-browser.mjs` (Chromium, Web Audio réel) : toutes les pistes proposées planifient dans l'hôte, et une courbe sur chacun des 21 effets modifie le PCM exporté après son mouvement, sans rien changer avant (`pcm-automation.json`).
