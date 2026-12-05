# AE.08 — Caractères VCA de bus et Vari-Mu

Le noyau de compresseur commun (`compressor-dsp.js`) passe de trois à cinq caractères. Aucun nouveau plugin n'est ajouté. Les caractères sont désormais proposés par les cinq compresseurs qui utilisent ce noyau :

| Plugin | Où | Avant |
|---|---|---|
| GLUE | piste | pas de caractère |
| CIRCUIT BUS | piste et master | pas de caractère |
| PRESS | master | pas de caractère |
| VECTOR COMP | piste et master | Clean / FET / Optique |
| HARDI VOCALCOMP | piste | Clean / FET / Optique |

## Les deux nouveaux caractères

| Caractère | Inspiré de | Comportement |
|---|---|---|
| VCA | Compresseur de bus SSL (série G) | Détection liée stéréo sur une moyenne de 2 ms, knee tel que réglé, aucune couleur ajoutée. La release est automatique, en deux temps : un étage rapide (le réglage Release) rattrape les transitoires, et un étage lent, chargé seulement par une compression qui dure, tient le bus. |
| Vari-Mu | Fairchild 670, Manley Variable-Mu | Le ratio monte avec le niveau : la réduction vaut (1 − 1/ratio) · d² / (d + 12) au-dessus du seuil. La compression est donc très douce juste au-dessus du seuil et tend vers le ratio réglé plus haut. Détection moyennée sur 5 ms, attaque d'au moins 1 ms, release ralentie par une compression qui dure (jusqu'à 4 × Release). La lampe ajoute des harmoniques paires qui croissent avec la réduction ; la sortie reste sans composante continue. |

Ce sont des **modèles de comportement** construits à partir des caractéristiques publiées de ces appareils, pas des simulations de leurs circuits. Le knee ne s'applique pas en Vari-Mu : la courbe est déjà progressive. La courbe de transfert de VECTOR COMP dessine la loi réelle de chaque caractère (`characterCurve`).

## Mesures (Chromium, vrai worklet, chemin du moteur)

Signal : 1 kHz à −6 dBFS, puis une sonde à −40 dBFS. Seuil à −30 dB, ratio 4:1, attaque 5 ms, release 180 ms. Les trois plugins (GLUE, CIRCUIT BUS, PRESS) donnent les mêmes valeurs, puisqu'ils partagent le noyau.

| Caractère | Retour à 1 dB après une frappe de 50 ms | Retour à 1 dB après 3 s de compression | 2ᵉ harmonique | Niveau pendant la compression |
|---|---|---|---|---|
| Clean | 0,52 s | 0,52 s | −304 dB | −27,0 dB |
| VCA | 0,54 s | 1,70 s | −304 dB | −27,1 dB |
| Vari-Mu | 0,64 s | 1,26 s | −43 dB | −21,1 dB |

## Compatibilité

Le défaut est Clean, et le chemin Clean n'est pas modifié. Une session ou un preset sans réglage de caractère sonne exactement comme avant : l'écart mesuré échantillon par échantillon est nul sur GLUE, CIRCUIT BUS et PRESS. Le caractère est un commutateur : il change d'un coup, sans glisser par les autres modèles.

Les racks de mastering exportés, les projets et les instantanés A/B enregistrés avant l'ajout d'un réglage se rouvrent avec la valeur par défaut de ce réglage. Avant cette correction, ils étaient refusés comme « invalides ». La liste des réglages ajoutés depuis AE.07 est dans `dist/control-compat.js`. Tout nouveau réglage d'un plugin existant doit y être ajouté. Une valeur enregistrée depuis toujours qui manque, ou une valeur non numérique, reste une erreur.

## Tests

- `tests/ae08-bus-compressors.test.mjs` : release automatique du VCA, loi statique et ratio croissant du Vari-Mu, harmoniques paires sans composante continue, attaque minimale.
- `tests/ae08-bus-compressors-browser.mjs` et le workflow `ae08-bus-compressors.yml` : les mêmes mesures à travers le moteur, pour les trois plugins.

Prochaine étape : AE.10, les saturations (lampe, bande, transformateur).
