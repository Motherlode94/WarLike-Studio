# Un seul moteur pour toutes les sessions

Il n'y a plus d'« ancien système ». Studio gardait jusqu'ici, pour chaque session, le comportement DSP de la version qui l'avait créée : loi de pan, latences, RELAY natif, EMBER 2x, niveaux d'instruments, niveau des prises. Désormais, toute session ouverte, importée ou rendue tourne sur le moteur actuel (`DSP_REVISION`).

## Mise à jour à l'ouverture (`dist/project-upgrade.js`)

Une session plus ancienne est mise à jour une seule fois, quand on l'ouvre. Un message indique ce qui a été fait. Ses données sont migrées pour que le mix garde son équilibre :

- **Instruments (AE.04) :** chaque fader d'instrument est déplacé de l'inverse de son trim. L'instrument sonne donc exactement aussi fort qu'avant dans ce mix, avec le moteur actuel.
- **Voix enregistrée :** une prise réglée sur sa crête est recalée sur son niveau chanté (0 VU). Le gain ajouté à la main sur le clip est conservé.
- **Le reste :** loi de pan en balance, latences compensées, repliement d'EMBER, RELAY reproductible, VOX DOUBLER à 4 voix… Ce sont des corrections : elles s'appliquent sans changer les données.

Le rendu hors ligne (export, analyse, écoute de session) applique la même mise à jour à sa copie du projet. Les démos d'usine en profitent donc aussi.

## Code et tests

- Le moteur utilise toujours la révision courante (`ctx.__dspRevision=DSP_REVISION`). L'échange de l'étage de pan pour les anciennes sessions est supprimé.
- Les vérifications qui contrôlaient l'ancien comportement (« la révision N garde… ») sont retirées des tests, puisque ce comportement n'est plus utilisé.
- `tests/project-upgrade.test.mjs` vérifie :
  - les faders compensés et bornés ;
  - une mise à jour faite une seule fois ;
  - les prises réalignées, en gardant le gain ajouté.
- `tests/project-upgrade-browser.mjs` vérifie qu'une session ancienne, une fois ouverte, est enregistrée à la révision courante avec son fader recalé.
