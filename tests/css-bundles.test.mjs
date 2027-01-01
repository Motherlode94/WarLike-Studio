import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {CSS_BUNDLES, buildCssBundle, checkCssBundles} from '../scripts/css-bundles.mjs';

const dist = path.resolve(import.meta.dirname, '..', 'dist');

test('the main page loads four stylesheets, in the original cascade order', async () => {
  const html = await readFile(path.join(dist, 'index.html'), 'utf8');
  const links = [...html.matchAll(/<link rel="stylesheet" href="(\.\/[^"]+\.css)">/g)]
    .map(match => match[1]);
  assert.deepEqual(links, [
    './styles-core.css',
    './design-system/warlike-foundation.css',
    './design-system/warlike-shell.css',
    './styles-faces.css',
  ]);
});

test('each bundle is the exact concatenation of its source sheets', async () => {
  await checkCssBundles(dist);
  for (const name of Object.keys(CSS_BUNDLES)) {
    const bundle = await readFile(path.join(dist, name), 'utf8');
    assert.equal(bundle, await buildCssBundle(dist, name), name);
    for (const file of CSS_BUNDLES[name]) {
      assert.ok(bundle.includes(`/* ==== ${file} ==== */`), `${name} contient ${file}`);
    }
  }
});

test('no source sheet needs path resolution inside a bundle', async () => {
  // Concatenation at the dist/ root is only safe while no source sheet
  // references another file: url(), @import and @charset would break or
  // change meaning once grouped.
  const seen = new Set();
  for (const files of Object.values(CSS_BUNDLES)) {
    for (const file of files) {
      assert.ok(!seen.has(file), `${file} apparaît dans deux paquets`);
      seen.add(file);
      const text = await readFile(path.join(dist, file), 'utf8');
      assert.ok(!/url\(|@import|@charset/.test(text), `${file} doit sortir du paquet`);
    }
  }
  assert.equal(seen.size, 51);
});
