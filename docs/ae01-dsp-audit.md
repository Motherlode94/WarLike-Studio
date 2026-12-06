# AE.01 — Audit DSP de WarLike Studio

Mesuré le 5 décembre 2026 dans Chromium, à 48 kHz, par le vrai chemin du moteur :

- **Effets :** une piste stéréo, un seul insert, capturée à la sortie de la piste avant le master. Aucune sécurité du master ne masque donc un dépassement.
- **Instruments :** rendus par `AudioEngine.renderRange`, le chemin de l'export, avec le master contourné.

Test : `tests/ae01-dsp-audit-browser.mjs`. Mesures complètes : `docs/ae01-dsp-measurements.json`.

Périmètre : **68 effets** et **53 instruments**. `sampler` est exclu, parce qu'il faut un sample de l'utilisateur.

Aucun effet ni instrument ne produit de NaN ou d'infini, ni de bruit propre sans signal d'entrée. Seul FORGE LOFI produit du bruit, et c'est voulu. Aucun ne s'auto-oscille après un burst de bruit.

## Méthode (par effet)

| Mesure | Signal | Ce qu'elle révèle |
|---|---|---|
| Saut à l'insertion | sinus 1 kHz à −18 dBFS, réglages par défaut, comparé à la piste contournée | changement de niveau en activant le plugin (AE.04) |
| THD 1 kHz | même signal, réglages « engagés » | coloration harmonique |
| Crête à chaud | sinus 1 kHz à −1 dBFS | dépassement de 0 dBFS créé par l'insert (AE.04) |
| Produits parasites à 7 kHz | sinus 7 kHz à −6 dBFS ; énergie hors fondamentale et hors harmoniques, référence sans effet −89 dB | repliement (aliasing) des non-linéarités (AE.03) |
| Bruit propre, fin de queue | silence ; burst de bruit de 0,5 s puis 5,5 s | souffle et auto-oscillation |
| Latence | impulsion ; premier échantillon à 10 % de la réponse, comparé à la latence déclarée (`effectLatency`) | compensation de latence (AE.05) |
| Image stéréo | accord sur HALO (pad stéréo, side/mid −3 dB) à travers l'insert | repli en mono (AE.04, AE.05) |
| Reproductibilité | le même burst rendu deux fois | export identique d'une fois à l'autre |
| Vitesse | secondes d'audio par seconde de calcul (rendu hors ligne) | coût CPU relatif (AE.02) |

Réglages « engagés » : un réglage d'intensité laissé à son minimum par défaut (mix 0, drive 0…) est mis à mi-course. Sans cela, ECHO, AURA et d'autres seraient mesurés comme de simples câbles.

## Constats, par priorité

### 1. Des inserts replient les pistes stéréo en mono (20 effets, 8 instruments touchés) — AE.04, AE.05

> **Corrigé (révision DSP 3).** Les instruments dont les voix finissent dans un `StereoPanner` sont désormais traités comme stéréo (`dist/stereo-instruments.js`) : HALO, la famille WL ATLAS à WL MATRIX listée, et toute piste dont une note porte un panoramique. Une piste n'est plus considérée comme mono à tort.
>
> Résultat mesuré : avec VECTOR EQ à plat, l'image et le niveau de **tous** les instruments restent inchangés (écart < 0,5 dB). Avant, 12 instruments perdaient 3 dB, ou 6 dB avec un panoramique extrême.
>
> Les sessions enregistrées avant cette révision gardent leur son, comme pour la correction du Q des filtres (révision 2). Le test le vérifie sur HALO en révision 2. Le registre (`stereoFold`, `instrumentFoldedByStudioInsert`, `instrumentLevelChangedByStudioInsert`) est vide.

Le moteur considère comme mono les pistes d'instruments qui ne sont ni acoustiques, ni EXO, ni bus (`inputChannels` = 1, `audio.js`). Les plugins des packs studio forcent leur sortie à ce nombre de canaux (`syncStudioEffect` : `channelCountMode='explicit'`). Un instrument stéréo perd donc son image dès qu'on insère l'un de ces effets, **même réglé à plat**, et son niveau baisse.

- **Effets :** VOX (SHIFT, FORMANT COLOR, AIR EQ, AMBIENCE, MIC COLOR, WARM, DOUBLER, TUNE, LEVEL, CLEAN), CIRCUIT (EQ, BUS, COLOR), ALTER (DOUBLE, ECHO, FILTER), VECTOR (EQ, COMP, LIMIT) et EXO STRIP.
- **Exemple :** sur HALO, VECTOR EQ à plat fait passer l'image de side/mid −3 dB à mono, avec −4,8 dB de niveau. ALTER DOUBLE, un doubleur stéréo, donne −7,5 dB.
- **Instruments stéréo touchés :** HALO (pad), WL ATLAS, WL VANGUARD, WL NEBULA, WL IMPERIAL, WL MBIRA, WL KORA et WL CHOIR.
- **Les autres familles conservent l'image :** TILT EQ, HARDI TILT, etc.

C'est le défaut le plus grave pour un studio : une égalisation neutre ne doit jamais changer l'image ni le niveau.

### 2. Latence non déclarée, donc non compensée — AE.03, AE.05

> **Corrigé (révision DSP 4).** Le délai du suréchantillonnage (Chromium : 128 échantillons en 2x, 192 en 4x, quelle que soit la fréquence) est mesuré une fois par navigateur (`dist/oversampling-latency.js`). Il est déclaré à la compensation de latence pour COLOR, EMBER, CIRCUIT COLOR, HARDI TAPE, VOX WARM, FORGE CLIP, FORGE HEAT et FORGE INFLATE.
>
> Le même délai est appliqué au chemin dry de tous ces processeurs, puisque chacun mélange dry et signal saturé. L'audit vérifie avec le Mix au minimum (`dryPathNotDelayed`) que le chemin dry de chaque processeur à latence déclarée arrive en même temps que son chemin traité. La compensation du rack de mastering reçoit aussi la révision de la session. L'audit a en effet trouvé une seconde arrivée à 128 ou 192 échantillons, c'est-à-dire un filtrage en peigne, dans EMBER, CIRCUIT COLOR, HARDI TAPE et VOX WARM. Les « baisses de niveau » de CIRCUIT COLOR (−5,2 dB) et de HARDI TAPE (−3,8 dB) venaient de ce peigne. Alignés, ces deux effets sont à +0,5 et +1,6 dB.
>
> EMBER, aligné, ajoute +4,6 dB, au lieu de +0,8 dB annulés en partie par le peigne. Il entre donc dans le constat 4.
>
> Les sessions antérieures gardent leur son et leur compensation. Le test le vérifie sur CIRCUIT COLOR en révision 3. VOX SHIFT a été vérifié ensuite : sa latence déclarée est exacte (voir plus bas).

| Effet | Mesurée | Déclarée |
|---|---|---|
| COLOR | 128 échantillons | 0 |
| FORGE CLIP | 192 | 0 |
| FORGE HEAT | 192 | 0 |
| FORGE INFLATE | 192 | 0 |
| VOX SHIFT | 5010 | 5400 |

Les quatre premiers utilisent le suréchantillonnage natif du `WaveShaperNode` (2x pour COLOR, 4x pour FORGE). Chromium y ajoute une latence que `effectLatency` ignore. Une piste avec l'un de ces effets arrive donc en retard sur les autres, et un envoi parallèle produit un filtrage en peigne.

EMBER est oversamplé en 2x et mélange un dry direct avec un wet retardé, d'où le même risque de peigne.

Pour VOX SHIFT, l'écart de 390 échantillons est à vérifier. La mesure à 10 % peut détecter la montée de la fenêtre avant l'arrivée du signal.

> **Vérifié : pas de défaut.** Sans transposition (0 demi-ton), la réponse de VOX SHIFT est un seul pic à **5400 échantillons**, exactement la latence déclarée (centre de la fenêtre de grains). Le pic d'une impulsion, le centre d'énergie et la corrélation croisée sur bruit donnent tous 5400. Pendant une transposition, le retard d'un pitch shifter à grains balaie la fenêtre autour de ce centre : à +4 demi-tons, le réglage par défaut, de 5010 à 5867 échantillons, centre d'énergie 5334. Le seuil à 10 % de l'audit captait le début de ce balayage. L'audit mesure désormais la latence de VOX SHIFT à 0 demi-ton.

### 3. Dépassement de 0 dBFS créé par l'insert — AE.04

> **Précision après analyse.** Pour ECHO, FORGE FLANGE, VOX FORMANT COLOR et AURA, le dépassement vient de la somme cohérente d'un sinus continu avec ses propres échos, son peigne ou sa résonance : c'est ce que ferait l'appareil réel, pas un défaut.
>
> **SWAY** a une vraie cause, la même que le constat 9 : son panoramique automatique utilise `StereoPannerNode`, qui additionne un canal dans l'autre sur un signal stéréo.
>
> **Corrigé pour SWAY en révision DSP 8 (AE.04, `docs/ae04-levels.md`).** Son panoramique automatique passe par la tranche de la console (AE.18), en balance : −1 dBFS en sortie pour −1 dBFS en entrée. Les sessions antérieures gardent l'ancien comportement.

Entrée à −1 dBFS :

- **SWAY :** +4,1 dBFS. Le trémolo ajoute sa modulation au gain unitaire, au lieu de rester sous 1.
- **FORGE FLANGE :** +1,7 dBFS, avec les réglages par défaut.
- **ECHO :** +1,4 dBFS, avec le mix à mi-course. Le feedback s'additionne au signal direct.
- **VOX FORMANT COLOR :** +0,4 dBFS.

Sur une piste chaude, chacun de ces effets écrête la suite de la chaîne.

### 4. Sauts de niveau à l'activation (au-delà de ±3,5 dB, réglages par défaut) — AE.04

> **Corrigé pour les saturateurs (révision DSP 5, `docs/ae04-calibration.md`).** COLOR, EMBER, HARDI TAPE, CIRCUIT COLOR et VOX WARM sont calibrés à 0 VU : le Drive ajoute des harmoniques, pas du volume. COLOR passe de +7,6 dB à +0,1 dB, sans changer sa distorsion harmonique (THD −42,3 dB).
>
> La mesure se fait désormais sur un bruit rose à −23 dBFS RMS. Un sinus montrait des peignes et des réductions de bruit qui ne reflètent pas le volume perçu : FORGE FLANGE −5,3 dB sur sinus, +1,1 dB sur bruit rose.
>
> Restent dans le registre, par conception :
> - les compresseurs sans compensation automatique (AE.07) ;
> - le débruiteur FORGE CLEAN ;
> - le rider FORGE RIDE ;
> - le gain de compensation intégré à FORGE CRUSH.

| Effet | Saut |
|---|---|
| FORGE CRUSH | +9,1 dB |
| COLOR | +7,7 dB |
| FORGE CLEAN | −5,8 dB |
| FORGE FLANGE | −5,3 dB |
| CIRCUIT COLOR | −5,2 dB |
| HARDI TAPE | −3,8 dB |

Un comparatif A/B trompe l'oreille : le plus fort semble meilleur. Un vrai équipement analogique est calibré à niveau égal, ou fournit une compensation automatique (AE.04).

### 5. Mise à niveau des instruments — AE.04

> **Corrigé en révision DSP 8 (AE.04, `docs/ae04-levels.md`).** Chaque instrument a un trim de sortie mesuré : une note seule culmine à −18 dBFS (0 VU), sauf si un accord de 8 notes à pleine vélocité dépasserait alors −1 dBFS. L'écart entre instruments passe de 27 dB à 2,1 dB (−20,1 à −18 dBFS), et aucun accord ne dépasse plus −0,9 dBFS. Les sessions antérieures gardent leurs niveaux.

- **Écart entre instruments :** une note seule culmine entre −36,9 dBFS (WL VOCAL FORMANT) et −10 dBFS (MONO bass), soit 27 dB d'écart pour la même vélocité. Les batteries (PULSE) atteignent −3,6 dBFS.
- **Accord de 8 notes à pleine vélocité :** il dépasse 0 dBFS sur MONO (+8,2), WL ABYSS (+3,1), STRING (+2,4) et VELVET (+0,9). La polyphonie est sommée sans réserve.

### 6. Export non reproductible — AURA

> **Corrigé pour AURA et le bruit partagé.** La réponse impulsionnelle d'AURA et le buffer de bruit partagé du moteur étaient tirés avec `Math.random()`. Chaque lecture et chaque export sonnaient donc un peu différemment, et ce qu'on entendait n'était jamais exactement ce qui était exporté. Ils viennent maintenant d'un bruit à graine fixe (`dist/seeded-noise.js`) : mêmes statistiques, même son à chaque fois.
>
> Aucune révision n'est nécessaire, puisque les anciennes sessions n'étaient de toute façon jamais rendues deux fois à l'identique. AURA et les batteries sont reproductibles (écart ≤ −138 dB). RELAY reste intermittent.

AURA ne rend jamais deux fois le même signal : l'écart entre deux rendus du même burst atteint −20,6 dB. Sa réponse impulsionnelle est donc tirée au hasard à chaque création. Deux exports d'un même projet diffèrent, ce qui gêne les comparaisons, les stems et la certification (AE.20).

RELAY a aussi différé, de façon intermittente (−28,6 dB), dans certaines exécutions complètes de l'audit. Il est reproductible quand on le mesure seul. L'origine est à chercher dans un état partagé entre instances. Ces deux points sont mesurés mais pas bloquants dans le test.

> **Corrigé pour RELAY en révision DSP 9 (AE.03, `docs/ae03-ember-relay.md`).** La cause était sa boucle de réinjection native : Chromium ajoute 128 échantillons (2,7 ms) de retard sur un ou deux des chemins de la boucle, selon l'ordre dans lequel il traite les nœuds, et cet ordre varie d'un rendu à l'autre. RELAY est désormais calculé dans un seul processeur : chaque répétition tombe exactement au temps demandé, et deux rendus sont identiques. RELAY rejoint ECHO dans le constat 3 (+0,1 dBFS : un sinus continu s'additionne à ses propres répétitions).

### 7. Repliement (aliasing) des saturations — AE.03

À 7 kHz, les saturations oversamplées restent au niveau de la référence (−88 à −89 dB) : COLOR, CIRCUIT COLOR, HARDI TAPE, VOX WARM, FORGE HEAT et FORGE INFLATE.

- **EMBER :** produits parasites à −70,8 dB, pour une THD de −31,7 dB. C'est le seul candidat à un suréchantillonnage plus élevé.

> **Corrigé en révision DSP 9 (AE.03).** EMBER passe en suréchantillonnage 4x : produits parasites au niveau de la référence (−89,1 dB dans l'audit ; −68,6 → −133,5 dB mesuré raie par raie), caractère inchangé (3ᵉ harmonique −46,7 dB dans les deux cas). La latence déclarée et l'alignement du dry suivent (192 échantillons).
- **FORGE CRUSH et FORGE LOFI :** le repliement fait partie de l'effet recherché.
- **Effets de modulation :** pour RING, ORBIT, SWAY, VOX DOUBLER, ALTER DOUBLE, FORGE FLANGE et FORGE SHARDS, la mesure capte les bandes latérales de modulation. Ce n'est pas du repliement.

Pour les instruments, cette mesure n'est qu'indicative : désaccord, chorus et échantillons inharmoniques s'y mêlent. Les synthétiseurs purs (MONO, WL ABYSS, WL MATRIX) sont à −88/−93 dB.

### 8. Coût de calcul — AE.02

Les plus lents, en secondes d'audio par seconde de calcul hors ligne :

- **Effets :** FORGE ALTER ×14, FORGE CLEAN ×30, EXO SPACE ×33, FORGE OTT ×37, AURA ×40.
- **Instruments :** EXO ×14, WL CRUNCH ×18, HARDI AMBIENT ×18, WL NEBULA ×19, HARDI STRINGS ×19.

Ce sont les premiers candidats pour l'architecture commune AudioWorklet/WASM.

### 9. Panoramique d'une piste stéréo : +6 dB du côté visé — AE.04, AE.18

> **Corrigé en révision DSP 7 (AE.18, `docs/ae18-console.md`).** Les pistes passent par la tranche de la WAR Analog Console : un signal stéréo est panoramiqué en balance, le côté opposé est atténué et rien n'est additionné (0 dB à fond à droite). Les signaux mono gardent la loi à puissance constante. Les sessions antérieures gardent l'ancienne loi.

`StereoPannerNode`, qui sert de pan de piste, ajoute le canal gauche dans le canal droit quand on panoramique à droite. C'est l'algorithme de la spécification Web Audio pour une entrée stéréo.

Un signal stéréo corrélé panoramiqué à fond à droite gagne donc **+6 dB** de ce côté, mesuré par l'audit sur une piste stéréo (+4,6 dB à mi-course). Une console réelle, ou le mode « Balance » d'un DAW, atténue le côté opposé sans additionner.

La correction touche la loi de panoramique de la console. Il faudra une révision DSP, et garder le paramètre `pan` automatisable. Elle relève d'AE.18 (WAR Analog Console) et d'AE.04.

## Architecture actuelle (pour AE.02)

- **18 processeurs AudioWorklet**, répartis dans 6 fichiers :
  - `compressor-worklet.js` : compresseur, de-esser ;
  - `forge-worklet.js` : 12 processeurs FORGE ;
  - `vector-limit-worklet.js` ;
  - `vocal-worklet.js` : pitch ;
  - `voice-shift-worklet.js` ;
  - `record-worklet.js`.
- **Les autres effets** sont des graphes de nœuds Web Audio natifs : `BiquadFilter`, `DelayNode`, `ConvolverNode`, `WaveShaperNode` et oscillateurs.
- **Le suréchantillonnage** passe uniquement par l'option native du `WaveShaperNode` (2x/4x), dans 11 endroits. Il n'y a pas de 8x, et sa latence n'est pas compensée (constat 2).
- **La latence déclarée** est centralisée dans `dynamics-timing.js` (`effectLatency`). C'est là qu'il faudra compléter les entrées manquantes.

## Ce que l'audit garde (registre)

Le test compare les constats mesurés à une liste connue (`KNOWN`) :

- un constat **nouveau** fait échouer la CI : c'est une régression ;
- un constat **corrigé** fait aussi échouer la CI tant qu'on ne l'a pas retiré de la liste. Chaque correction met ainsi à jour ce document et le registre dans la même PR.

## Ordre de correction proposé

1. ~~Repli mono et niveau des plugins des packs studio (constat 1)~~ : corrigé en révision DSP 3.
2. ~~Latences manquantes et alignement dry/wet (constat 2)~~ : corrigé en révision DSP 4.
3. Plafonds (constat 3) : ~~SWAY~~ corrigé en révision DSP 8 ; FORGE FLANGE, ECHO, VOX FORMANT et AURA sont le comportement attendu de l'appareil. Calibration à niveau égal (constat 4) : corrigée pour les saturateurs (révision 5).
4. ~~Réserve de polyphonie des instruments (constat 5)~~ : corrigé en révision DSP 8.
5. ~~Réponse impulsionnelle d'AURA à graine fixe (constat 6)~~ : corrigé. ~~Écart intermittent de RELAY~~ : corrigé en révision DSP 9 (AE.03).
6. ~~Loi de panoramique des pistes stéréo (constat 9)~~ : corrigé en révision DSP 7 (AE.18).
