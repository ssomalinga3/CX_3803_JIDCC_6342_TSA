// Packages three.js (pinned in package.json) for the offline model viewer WebView.
//   node scripts/package-model-renderer.mjs          # write the asset
//   node scripts/package-model-renderer.mjs --check  # fail if it is stale
import { build } from 'esbuild';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// three's exports map hides package.json; resolve its main build and walk up.
const root = join(dirname(require.resolve('three')), '..');
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('model-renderer-entry.mjs', import.meta.url))],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  legalComments: 'none',
  target: ['safari16', 'chrome100'],
  // DRACOLoader derives default decoder URLs from import.meta.url at load time. The
  // viewer serves the inlined decoder instead, so any well-formed base will do.
  define: { 'import.meta.url': JSON.stringify('https://model.cascade.invalid/renderer/') },
});
const js = outputFiles[0].text;
const [draco, license, metadata] = await Promise.all(
  // The pure-JS glTF decoder avoids WebAssembly, so the page CSP needs no wasm source.
  ['examples/jsm/libs/draco/gltf/draco_decoder.js', 'LICENSE', 'package.json'].map((file) =>
    readFile(join(root, file), 'utf8'),
  ),
);
const content =
  JSON.stringify({
    version: JSON.parse(metadata).version,
    sha256: createHash('sha256').update(js).update(draco).digest('hex'),
    js,
    draco,
    license,
  }) + '\n';
if (Buffer.byteLength(content) > 2_000_000) throw new Error('Model renderer exceeds 2 MB budget');
const output = fileURLToPath(new URL('../assets/model-viewer/renderer.json', import.meta.url));
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')) !== content)
    throw new Error('Model renderer asset is stale');
} else {
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, content);
}
console.log(`three.js ${JSON.parse(metadata).version}: ${Buffer.byteLength(content)} bytes`);
