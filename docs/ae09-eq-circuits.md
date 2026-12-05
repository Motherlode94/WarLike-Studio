# AE.09 — Circuits de CIRCUIT EQ

CIRCUIT EQ gagne un réglage **Circuit**. La recette des filtres est unique (`dist/circuit-eq-model.js`) : la même sert au traitement et à la courbe affichée, si bien que **la courbe est le son**. Mesuré dans Chromium, l'écart entre le son et la courbe est inférieur à 0,01 dB.

| Circuit | Inspiré de | Ce qui change |
|---|---|---|
| Proportionnel (défaut) | API 550 | La loi existante : le Q des cloches se resserre quand le gain augmente. Inchangée. |
| Console | SSL série E | Q constant de 0,9 sur les cloches, quel que soit le gain. |
| Inductance | Neve 1073 | Cloches plus étroites (Q 1,6). Le shelf grave relevé est suivi d'un creux, et le shelf aigu est précédé d'une montée large. |
| Passif | Pultec EQP-1A | Cloches larges (Q 0,45). Une basse relevée s'accompagne du creux que montre un égaliseur passif juste au-dessus (l'astuce Pultec) ; une basse coupée, de la bosse symétrique. La loi est linéaire en gain, si bien qu'une automation qui passe par 0 dB reste exacte. La bande aiguë ajoute une montée large. |

Ce sont des modèles de comportement tirés des courbes publiées de ces appareils, pas des simulations de leurs composants. Aucun nom de fabricant n'apparaît dans l'interface : seulement les familles de circuits.

## Exemple mesuré

Réglage : grave +8 dB à 100 Hz, bas-médium −6 dB à 600 Hz, présence +4 dB à 3 kHz, air +6 dB à 10 kHz.

| Hz | Proportionnel | Console | Inductance | Passif |
|---|---|---|---|---|
| 100 | +3,9 | +3,8 | +3,0 | +1,5 |
| 220 | 0,0 | −0,7 | −1,8 | −6,0 |
| 1000 | −1,1 | −2,5 | −1,4 | −3,6 |
| 5500 | +1,3 | +1,9 | +2,2 | +4,0 |
| 15000 | +5,6 | +5,7 | +5,8 | +7,1 |

## Compatibilité

Proportionnel reste le défaut, avec les mêmes filtres et les mêmes valeurs. Les deux filtres de forme ajoutés sont à 0 dB, ce qui donne une identité exacte. L'automation d'une bande déplace aussi son filtre de forme selon le circuit choisi. La face CIRCUIT EQ accepte les hôtes sans ce réglage.

## Tests

- `tests/circuit-eq-circuits.test.mjs` : réponse plate à 0 dB pour chaque circuit, loi d'origine conservée, largeur des cloches, creux passif, forme des shelves à inductance.
- `tests/circuit-eq-circuits-browser.mjs` et le workflow `circuit-eq-circuits.yml` : des sinus à travers le moteur comparés à la courbe, pour les quatre circuits.
