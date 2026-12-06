# AE.20 — Certification des exports

L'export de Studio peut maintenant **certifier** ce qu'il produit. Il suffit de cocher **Certifier l'export (AE.20)** dans la fenêtre Exporter le morceau, et chaque export certifié est accompagné d'un certificat. Le module est `dist/export-certification.js`.

## Ce que le certificat atteste

| Contrôle | Comment | Critère |
|---|---|---|
| **Reproductible** | Chaque fichier est rendu deux fois, puis les deux rendus sont comparés échantillon par échantillon. | Écart maximal ≤ **−120 dBFS** |
| **Complet** (export de stems) | Les stems qui arrivent au master (pistes et bus routés vers le master) sont additionnés, puis comparés à l'entrée du master : le mix rendu sans la chaîne master et avec le fader master à 0 dB. | Résidu ≤ **−90 dB** sous la crête |
| **Sain** | PCM fini, aucun échantillon à 0 dBFS ou au-dessus (contrôle WAR EXPORT RACK). | Aucun blocage |

L'export n'est **certifié** que si tous les contrôles passent. Sinon le certificat est quand même produit, avec la mention NON CERTIFIÉ et le contrôle en défaut.

Pourquoi −120 dBFS et pas « identique au bit près » ? Web Audio ne garantit pas des rendus identiques au bit : ses calculs vectoriels peuvent arrondir le dernier bit d'un flottant différemment d'un rendu à l'autre. On mesure des écarts de l'ordre de −145 dBFS, bien sous le bruit d'un fichier 16 bits (−96 dB) et de tout convertisseur réel. Un vrai défaut ressort largement au-dessus. Par exemple, l'ancien RELAY à boucle native, conservé dans les sessions de révision ≤ 8, différait de −18,5 dB d'un rendu à l'autre.

Le null test vérifie que le routage ne perd rien et ne compte rien deux fois. Une piste routée vers un bus n'est comptée que dans le stem du bus, et un envoi auxiliaire arrive dans le bus. Les résidus mesurés vont de −120 à −135 dB.

## Le certificat

- **Stems et bus :** `<projet>_certificat.json` et `<projet>_certificat.txt` sont ajoutés dans le ZIP.
- **Mix ou piste :** un lien **Certificat · certifié / non certifié** apparaît à côté du lien du WAV. Le WAV et son certificat sont publiés ensemble, une fois l'export réussi. Un export non certifié retire le certificat précédent ; un export annulé ou en échec laisse la paire précédente intacte.
- **Contenu :**
  - le projet, la révision DSP et la version de Studio ;
  - tous les réglages d'export ;
  - le résultat et la mesure de chaque contrôle ;
  - pour chaque fichier : durée, crête, true peak estimé, LUFS, écart entre les deux rendus, empreinte du PCM et SHA-256 du fichier WAV (sauf en écriture directe sur disque).

Le certificat atteste des contrôles automatiques sur ce rendu. Il ne remplace ni une écoute, ni les exigences propres à un distributeur.

## Dither à graine fixe

Le dither TPDF des exports 16 et 24 bits tirait son bruit avec `Math.random()`, donc deux exports identiques ne donnaient jamais les mêmes octets. Il vient maintenant d'une source à graine fixe (xorshift). La distribution est la même (triangulaire, ±1 LSB), mais le bruit ajouté est désormais le même à chaque export. Deux exports d'un même projet ne diffèrent plus que par les arrondis du moteur : quelques pas de 24 bits au plus, sous −120 dBFS (4 pas mesurés en CI).

Pendant un export en blocs, une seule source sert tout le fichier : le bruit ne se répète pas d'un bloc à l'autre.

## Coût

Certifier fait rendre chaque fichier deux fois, et ajoute un rendu pour le null test d'un export de stems. Un export certifié prend donc environ deux fois plus de temps. C'est pour ça que la certification est une option.

## Tests

- `tests/ae20-certification.test.mjs` :
  - empreinte PCM, écart entre rendus et seuil ;
  - dither reproductible ;
  - destinations vers le master et null test ;
  - statut du certificat, texte.
- `tests/ae20-certification-browser.mjs`, par la vraie fenêtre d'export, sur une session avec instruments, un bus alimenté par une sortie et par un envoi, et une chaîne master :
  - stems certifiés, avec le certificat dans le ZIP ;
  - SHA-256 conforme aux octets ;
  - réexport identique à −120 dBFS près ;
  - un export non certifié après un export certifié n'affiche plus l'ancien certificat ;
  - mix certifié.
- Workflow : `.github/workflows/ae20-certification.yml`.
