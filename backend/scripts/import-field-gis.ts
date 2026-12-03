import { URL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { importFieldGis } from '../src/db/field-gis.js';
import { localDatabaseUrl } from './local-config.mjs';

try {
  const layer = process.argv[2];
  if (!layer || process.argv.length !== 3 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(layer)) {
    throw new Error('Provide one field layer slug');
  }
  const bytes = await readFile(new URL(`../../data/field-gis/${layer}.geojson`, import.meta.url));
  if (bytes.length > 1_500_000) throw new Error('Field layer exceeds the offline snapshot budget');
  await importFieldGis(localDatabaseUrl(), layer, JSON.parse(bytes.toString('utf8')));
  console.log(`Imported field GIS layer ${layer}.`);
} catch {
  console.error('Field GIS import failed. Check the layer slug, snapshot, PostGIS and migrations.');
  process.exitCode = 1;
}
