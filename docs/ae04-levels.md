# AE.04 — Niveau des instruments et panoramique de SWAY (révision DSP 8)

Cette révision corrige deux constats de l'audit AE.01 : le 5 (mise à niveau des instruments) et le 3 pour SWAY (dépassement de 0 dBFS). Aucun nouveau plugin n'est ajouté.

## Instruments alignés sur 0 VU

À vélocité égale, une note culminait entre −37 dBFS (WL VOX) et −10 dBFS (MONO bass) : 27 dB d'écart. En plus, un accord de 8 notes à pleine vélocité dépassait 0 dBFS sur MONO (+8,2), WL ABYSS (+3,1), STRING (+2,4) et VELVET (+0,9).

En studio, chaque appareil d'un rack est aligné sur le niveau nominal de la console. Chaque instrument a maintenant un **trim de sortie** mesuré à travers le moteur (`dist/instrument-levels.js`), qui suit trois règles :

- une note (La 3, vélocité 0,85) culmine à **−18 dBFS**, le 0 VU de la console (AE.18) ;
- sauf si un accord de 8 notes à pleine vélocité dépasserait alors **−1 dBFS** : le trim est alors baissé pour garder cette réserve ;
- le trim reste entre −24 et +24 dB.

Le trim agit à l'entrée de la piste, avant les inserts. Les plugins reçoivent donc le niveau aligné, et leurs réglages (seuils, drive) se comportent pareil d'un instrument à l'autre.

| | Avant | Révision 8 |
|---|---|---|
| Écart entre instruments (une note) | 27 dB (−36,9 à −10 dBFS) | **2,1 dB** (−20,1 à −18 dBFS) |
| Accord de 8 notes le plus fort | +8,2 dBFS (MONO bass) | **−0,9 dBFS** |
| Accords au-dessus de 0 dBFS | 4 instruments | aucun |

Exemples de trims :

| Instrument | Trim | Une note | Accord de 8 notes |
|---|---|---|---|
| MONO bass | −9,2 dB | −19,2 dBFS (limité par l'accord) | −1,0 dBFS |
| VELVET keys | −1,9 dB | −19,0 dBFS (limité par l'accord) | −1,0 dBFS |
| Piano | −1,6 dB | −18,0 dBFS | −5,9 dBFS |
| Pad | +9,1 dB | −18,0 dBFS | −3,7 dBFS |
| EXO | +10,1 dB | −18,0 dBFS | −2,0 dBFS |
| HARDI STRINGS | +17,3 dB | −18,0 dBFS | −5,7 dBFS |
| WL VOX | +18,9 dB | −18,0 dBFS | −4,2 dBFS |

Les instruments limités par leur accord (MONO bass, VELVET, STRING, WL ABYSS, ORIGINS…) empilent des oscillateurs riches qui s'additionnent fortement en polyphonie : leur note seule reste à 1 ou 2 dB sous la cible.

Ne sont pas concernés : les batteries (PULSE), le sampler (le niveau dépend de l'échantillon de l'utilisateur), les pistes audio et les bus.

## SWAY : panoramique en balance

Le panoramique automatique de SWAY utilisait `StereoPannerNode`. Comme pour le pan des pistes (AE.18, constat 9), ce nœud additionne un canal dans l'autre sur un signal stéréo : +6 dB aux extrêmes de la modulation.

SWAY passe maintenant par la tranche de la console, en balance. Le LFO pilote son paramètre `pan` exactement comme avant, mais rien n'est plus additionné. Mesure sur un signal stéréo corrélé, pan à fond : **+6,02 dB → 0,00 dB**.

## Compatibilité

- Les sessions de révision 7 ou antérieure gardent leurs niveaux et l'ancien SWAY. C'est vérifié par le test : VELVET et l'accord de MONO bass sont inchangés en révision 7.
- Les sessions d'usine (démos) n'ont pas de révision, donc elles ne bougent pas.
- Les nouvelles sessions sont en révision 8.

## Remesurer

Si un instrument change de son, il faut recalculer ses trims :

```bash
AE04_MEASURE=1 node tests/ae04-levels-browser.mjs   # imprime la table à coller dans instrument-levels.js
```

Le test normal échoue si un instrument n'a pas de trim, si une note s'écarte de plus de 0,5 dB de la cible (hors limitation par l'accord) ou si un accord dépasse −0,7 dBFS.

## Tests

- `tests/ae04-levels.test.mjs` : règle de calcul, bornes, activation par révision, tous les instruments couverts.
- `tests/ae04-levels-browser.mjs` :
  - les 52 instruments mesurés à travers le moteur ;
  - révision 7 inchangée ;
  - SWAY en révision 7 et en révision 8.
- L'audit AE.01 retire SWAY et les accords de son registre.
- Workflow : `.github/workflows/ae04-levels.yml`.
