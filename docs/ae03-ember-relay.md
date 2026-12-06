# AE.03 — EMBER suréchantillonné 4x, RELAY reproductible (révision DSP 9)

Cette révision corrige les deux derniers points ouverts de l'audit AE.01 : le repliement d'EMBER (constat 7) et l'écart intermittent de RELAY (constat 6). Aucun nouveau plugin n'est ajouté.

## EMBER : suréchantillonnage 4x

EMBER pousse le signal dans une tangente hyperbolique, jusqu'à ×16 avec Drive au maximum. Suréchantillonnée en 2x, sa courbe produisait des harmoniques au-delà de la bande, qui revenaient en fréquences parasites (repliement) non harmoniques.

À partir de la révision 9, le `WaveShaperNode` d'EMBER est suréchantillonné en **4x**. Mesure sur un sinus de 7 kHz à −6 dBFS, avec les réglages par défaut et le mix à 100 % :

| | Révision 8 (2x) | Révision 9 (4x) |
|---|---|---|
| Plus forte raie repliée | −68,6 dB | **−133,5 dB** |
| Produits parasites (méthode de l'audit) | −70,8 dB | **−89,1 dB**, le niveau du signal sec |
| 3ᵉ harmonique (le caractère) | −46,7 dB | −46,7 dB |

- **Latence :** passer en 4x la porte de 128 à 192 échantillons. Elle est déclarée à la compensation de délai (`effectLatency`), et la voie sèche est retardée d'autant : à 50 % de mix, une impulsion ressort en un seul pic, sans filtrage en peigne.
- **Calibration :** la calibration à 0 VU (AE.04) ne change pas, car elle dépend de la courbe et non du suréchantillonnage.

## RELAY : un seul processeur, des rendus identiques

RELAY était un circuit natif bouclé : DelayNode → gain → filtre → DelayNode → … Chromium doit couper cette boucle pour la calculer. Il ajoute alors **128 échantillons (2,7 ms)** sur le chemin de réinjection droite → gauche, et selon l'ordre dans lequel il traite les nœuds, parfois aussi sur le chemin gauche → droite. Cet ordre change d'un rendu à l'autre. Deux exports du même projet pouvaient donc différer (−18,5 dB d'écart à partir de la première répétition croisée), et les répétitions tombaient en retard sur le tempo.

RELAY est maintenant calculé dans un AudioWorklet (`relay-dsp.js`, `relay-worklet.js`), avec le même circuit :

```
gauche = retardG( entrée + tonG( feedback · droite ) )
droite = retardD( tonD( feedback · gauche ) )
sortie = 0,7 · [gauche, droite]
```

- **Entrée stéréo :** elle est sommée en mono (L+R), comme le faisaient les panoramiques à fond du circuit natif.
- **Retards :** ils sont lus avec interpolation linéaire, comme `DelayNode`.
- **Filtres de ton :** ce sont les passe-bas biquad de Web Audio, avec le Q en dB.
- **Timing :** chaque répétition tombe exactement au temps demandé (Time, puis Time × 1,5 à droite, etc.).
- **Reproductibilité :** six rendus intercalés entre d'autres effets sont identiques à l'échantillon près.
- **Automation :** Feedback, Tone et Mix restent automatisables.

L'audit mesure maintenant RELAY comme ECHO. Un sinus continu additionné à ses propres répétitions atteint +0,1 dBFS : c'est le comportement attendu, rangé dans le constat 3.

## Compatibilité

Les sessions de révision 8 ou antérieure gardent EMBER en 2x et le circuit natif de RELAY. Elles sonnent donc exactement comme avant, y compris l'irrégularité de RELAY.

## Tests

- `tests/ae03-relay.test.mjs` :
  - positions des répétitions, somme stéréo, mono non doublé ;
  - interpolation, filtre identique à Web Audio, stabilité à fort feedback ;
  - activation par révision.
- `tests/ae03-ember-relay-browser.mjs`, à travers le moteur :
  - répétitions à l'heure et rendus identiques ;
  - RELAY natif conservé en révision 8 ;
  - repliement d'EMBER en 2x et en 4x, même caractère, voie sèche alignée.
- L'audit AE.01 met à jour son registre.
- Workflow : `.github/workflows/ae03-ember-relay.yml`.
