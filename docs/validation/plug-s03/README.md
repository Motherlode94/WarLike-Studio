# PLUG-S.03 — Plugins en bypass impossibles à manquer

Signalement : « quand je place un plugin, actif ou pas, rien ne change sur la piste ».

Diagnostic sur la session de l'utilisateur (BOLINGO — DUO) :
- Les 39 inserts des 16 pistes étaient enregistrés avec `enabled: false`. C'est le cas de VOX CLEAN, VOX TUNE, VECTOR EQ, VECTOR COMP et SIBIL sur chaque voix, ainsi que des bus.
- La chaîne master était elle aussi en bypass.
- Le moteur sautait donc ces plugins, comme il le doit.
- L'interface ne le montrait que par un point de 8 px et un nom légèrement jaune. Les plugins avaient l'air actifs.
- Une fois réactivés, ils agissent bien. C'est vérifié dans le moteur (piste → bus → master) et en lecture dans l'application.

Correction :
- Un insert en bypass affiche **BYP** sur fond ambre, avec le nom barré et un fond hachuré.
- À l'ouverture d'une session qui contient des plugins coupés, un bandeau les compte, piste par piste et sur le master, et propose **Activer** ou **Garder en bypass**. Activer est annulable.

Preuves :
- `tests/bypass-report.test.mjs`.
- `tests/bypass-notice-browser.mjs` (Chromium). La session importée affiche BYP et le bandeau. Pendant la lecture, « Activer » fait passer le niveau entendu de −13,3 à −39,2 dBFS (les compresseurs agissent). La session enregistrée garde les plugins actifs.
- Captures : `before.png` et `after.png`.
