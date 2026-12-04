# Jeu MIDI et retour casque direct

## Notes jouées

Le clavier MIDI et les touches du Piano Roll utilisent Note On/Note Off au
lieu de la préécoute de 0,6 seconde. Les synthétiseurs tiennent la note jusqu’au
relâchement, suivi du Release de l’instrument (15 ms à 4 s). Les sons pincés,
percussifs et les samples sans boucle conservent leur décroissance naturelle.
Le rendu des notes déjà placées dans les projets ne change pas.

Le périphérique, le canal MIDI et la hauteur identifient chaque touche.
La pédale CC64 retient les notes relâchées ; sa durée est intégrée aux notes
enregistrées pour conserver ce jeu dans la lecture et l’export MIDI actuel,
qui ne sauvegarde pas une piste CC séparée. CC120/123 arrêtent les notes et
CC121 remet le sustain à zéro. Pitch bend, aftertouch et MPE restent distincts.

Le changement de piste/clip, la fermeture du Piano Roll, la perte de focus,
le passage de l’onglet en arrière-plan et la déconnexion du clavier libèrent
les notes. Note Off reçu pendant l’initialisation audio ou le chargement d’une
banque empêche le départ tardif de cette note. Le moteur borne les touches
actives à 32, les voix en cours de relâchement à un pool de 64 et les notes
abandonnées à une heure ; il ne crée pas de nouveaux buffers d’une heure.

## Retour casque

Le retour microphone rejoint désormais la sortie d’écoute après le mix traité.
Il ne traverse ni les inserts, ni les bus, ni les départs, ni le Master DSP, ni
les délais de compensation. Il suit niveau, panoramique, polarité, Mute/Solo,
Trim/VCA de sa piste et le volume Master. Les commandes et traitements des bus
ne commandent pas ce retour direct. Les réglages de niveau IN 1/IN 2 restent
indépendants ; le retour est déconnecté à l’arrêt de la prise ou du monitoring.

Les prises PCM restent indépendantes de ce retour. Les traitements de la
session restent actifs pour la lecture et l’export. Le chanteur entend sa voix
directe sans ces effets, même si les plugins restent présents et actifs dans
la session. Il ne s’agit pas du monitoring matériel d’une interface : le délai
du navigateur, des conversions et du périphérique demeure. Aucune promesse de
latence totale nulle n’est faite.

## Mixeur

Les libellés de tranche, d’entrée, de pan et de Master utilisent les couleurs
du thème. Les accès VOX STUDIORACKS, Templates et Presets WAR occupent deux
lignes, avec leurs noms accessibles et sans écraser les trois noms sur une
seule ligne étroite. Le défilement reste interne à la banque d’inserts.

## Validation

- `npm test`, `npm run check`, `npm run build`.
- Tests Node : sustain et durée enregistrée, isolation des claviers/canaux,
  répétition de touches, déconnexion, chargement asynchrone, Release et pool.
- `tests/live-session-browser.mjs` : AudioWorklet/OfflineAudioContext réels,
  tenue après 0,6 s et silence après relâchement (5 moteurs à 44,1/48 kHz),
  impulsion du retour direct à 44,1/48/96 kHz avec piste/bus/Master à latence,
  commandes MIDI du vrai Piano Roll, thèmes et accès du mixeur FL/PT.
- Workflow `Studio live MIDI and direct monitoring` : rapport JSON et captures
  dans `studio-live-session`. Les contrôles existants de sauvegarde, PCM,
  fenêtres et enregistrement restent requis sur la même révision.

Le plafond de prise de 20 minutes, le rendu hors ligne en mémoire et le
limiteur de crêtes d’échantillons ne sont pas modifiés. Les essais physiques
de deux microphones, de latence casque, de sessions prolongées et de
synchronisation authentifiée entre deux appareils restent à effectuer.
