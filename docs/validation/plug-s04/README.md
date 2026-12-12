# PLUG-S.04 — Des instruments qui ne sonnent plus pareil

Signalement : « pour les instruments, plusieurs plugins utilisent une même tonalité ».

Mesure sur `main` (`before-main.json`), corrélation des formes d'onde de la même note (1 = identique) :
- HARDI MBIRA = HARDI MALLET (0,999). Les HARDI n'étaient que trois oscillateurs par famille.
- HARDI HARPA ≈ HARDI PULSE (0,995).
- WL STEEL ≈ WL CLEAN (0,995), WL NYLON ≈ WL JAZZ (0,966).

Causes et corrections :
1. **Corde pincée.** Le poids du filtre de boucle était bloqué à 0,48 pour toute brillance inférieure à sr/4, donc Brightness ne changeait rien (PLUCK, guitares WL, TITAN). Brightness couvre maintenant toute la plage (`stringLoopWeight`).
2. **Guitares.** Les sept guitares partageaient les mêmes réglages de départ. Chacune part maintenant de sa propre sonorité : brillance, position du médiator, amortissement, décroissance et drive. Les sessions gardent leurs valeurs.
3. **HARDI.** Les instruments HARDI qui ont un équivalent enregistré dans Studio jouent ces enregistrements : HARPA → harpe, MBIRA → kalimba, CELESTA → vibraphone, MALLET → marimba, FLUTE → flûte, BRASS → trompette, STRINGS → violoncelles. Les réglages HARDI gardent leur sens. REED, CHOIRA, SOUL, PULSE et AMBIENT restent synthétisés.
4. **Niveaux.** Ils sont re-mesurés avec AE.04 pour les instruments touchés. `tests/ae04-levels-browser.mjs` passe pour les 52 instruments (une note à −18 dBFS, accords ≤ −1 dBFS).

Preuves :
- `tests/instrument-identity-browser.mjs` (Chromium) : échoue sur `main`, passe sur cette branche. 22 instruments testés, la paire la plus proche est à 0,86 (`instrument-identity.json`).
