// Regroupe les feuilles de style de la page principale en deux paquets.
//
// Avant : dist/index.html chargeait 53 feuilles de style bloquantes
// (531 887 octets, Cache-Control: no-cache), donc 53 requêtes à revalider
// avant le premier affichage, surtout coûteuses sur mobile.
// Après : 4 requêtes (styles-core.css, les deux feuilles design-system,
// styles-faces.css), dans le même ordre de cascade qu'avant : le paquet
// « core » contient les feuilles qui précédaient design-system, le paquet
// « faces » celles qui le suivaient. Les styles en ligne de index.html
// restent entre les deux, comme avant.
//
// Les feuilles sources restent dans dist/ et font foi : les paquets sont
// générés, jamais édités à la main. Après avoir modifié une feuille source,
// relancer `node scripts/css-bundles.mjs` ; `npm run build` échoue si un
// paquet n'est plus à jour.
//
// La concaténation n'est sûre que parce qu'aucune feuille source ne contient
// url(), @import ou @charset (vérifié par tests/css-bundles.test.mjs) : si
// une feuille en gagne un, il faut la sortir du paquet ou résoudre le chemin.
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const CSS_BUNDLES = {
  'styles-core.css': [
    'style.css',
    'studio.css',
    'android.css',
    'pro-recording.css',
    'studio-clarity.css',
    'plugin-faces.css',
    'circuit-bus-face.css',
    'reference-workspace.css',
    'view-options.css',
    'track-editing-grab.css',
  ],
  'styles-faces.css': [
    'plugin-identity.css',
    'vector-comp-face.css',
    'vector-limit-face.css',
    'vector-suite.css',
    'circuit-eq-face.css',
    'circuit-color-face.css',
    'circuit-suite.css',
    'vox-level-face.css',
    'vox-mix-face.css',
    'vox-clean-face.css',
    'vox-tune-face.css',
    'vox-air-face.css',
    'vox-ambience-face.css',
    'vox-suite.css',
    'vox-pro-face.css',
    'exo-space-face.css',
    'war-console.css',
    'exo-focus-face.css',
    'exo-air-face.css',
    'exo-strip-face.css',
    'exo-suite.css',
    'alter-face.css',
    'instrument-audit.css',
    'expansion-hardware.css',
    'plugin-command-bar.css',
    'plugin-browser.css',
    'instru-bank.css',
    'instrument-faces.css',
    'mix-master-templates.css',
    'effect-faces.css',
    'session-preview.css',
    'recording-count-in.css',
    'recording-range.css',
    'take-audition.css',
    'warlike-update-status.css',
    'war-rack-browser.css',
    'master-rack-ui.css',
    'bundle-skins.css',
    'plugin-compact.css',
    'track-duplicate.css',
    'sound-card.css',
  ],
};

export async function buildCssBundle(dist, name) {
  const parts = [
    `/* Paquet généré par scripts/css-bundles.mjs — ne pas éditer à la main.\n` +
    `   Sources, dans l'ordre de cascade : ${CSS_BUNDLES[name].join(', ')} */\n`,
  ];
  for (const file of CSS_BUNDLES[name]) {
    const text = await readFile(path.join(dist, file), 'utf8');
    parts.push(`\n/* ==== ${file} ==== */\n`, text.endsWith('\n') ? text : text + '\n');
  }
  return parts.join('');
}

export async function checkCssBundles(dist) {
  for (const name of Object.keys(CSS_BUNDLES)) {
    const expected = await buildCssBundle(dist, name);
    const actual = await readFile(path.join(dist, name), 'utf8').catch(() => null);
    if (actual !== expected) {
      throw new Error(
        `dist/${name} n'est plus à jour avec ses feuilles sources : ` +
        'relancer `node scripts/css-bundles.mjs`.',
      );
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(import.meta.dirname, '..', 'dist');
  for (const name of Object.keys(CSS_BUNDLES)) {
    const content = await buildCssBundle(dist, name);
    await writeFile(path.join(dist, name), content);
    console.log(`dist/${name} : ${CSS_BUNDLES[name].length} feuilles, ${content.length} caractères.`);
  }
}
