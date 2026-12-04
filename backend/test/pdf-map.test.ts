import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import { createApp } from '../src/app.js';
import { withDatabase } from '../src/db/client.js';
import {
  importPdfMap,
  pdfMapLayers,
  pdfMapReplacements,
  readPdfMap,
  validatePdfMap,
} from '../src/db/pdf-map.js';
import {
  importFieldGis,
  readCityParkBoundary,
  retiredParkBoundaryLayerIds,
} from '../src/db/field-gis.js';
import { importBoundaryMap } from '../src/db/boundary-map.js';
import { importSourceMap } from '../src/db/source-map.js';
import { importOfficialTrails, readOfficialTrails } from '../src/db/official-trails.js';
import { createLayersRepository } from '../src/modules/gis/layers.repo.js';
import { localDatabaseUrl } from '../scripts/local-config.mjs';
import { ensureUnrelatedLayer, UNRELATED_LAYER } from './unrelated-layer.js';
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const snapshot = readPdfMap();
const legacy = read('../../data/cascade-springs/features.geojson');
const boundary = read('../../data/cascade-springs/approximate-boundary.geojson');
const city = read('../../data/field-gis/atlanta-park-boundary.geojson');
const archiveBoundary = snapshot.features.find(
  (feature) => feature.properties.feature_kind === 'boundary',
)!;
const [retiredBoundaryId] = retiredParkBoundaryLayerIds;

test('selects the City boundary and publishes each retained PDF context feature once', () => {
  const replacements = pdfMapReplacements(validatePdfMap(snapshot));
  expect(replacements.map((r) => r.collection.features.length)).toEqual([1, 2, 2, 3, 3, 13]);
  expect(replacements.flatMap((r) => r.collection.features).map((f) => f.id)).toHaveLength(24);
  expect(replacements[0]).toEqual(readCityParkBoundary());
  expect(replacements[0]!.collection.features[0]!.geometry).not.toEqual(archiveBoundary.geometry);
  const landmarks = replacements[5]!.collection.features;
  const publishedIds = new Set(landmarks.map((f) => f.id));
  expect(
    snapshot.features
      .filter((f) => f.geometry.type === 'Point' && !publishedIds.has(f.id))
      .map((f) => f.properties.name)
      .sort(),
  ).toEqual([
    'Left on Terrace Trail (My Maps annotation)',
    'Old Building',
    'Park boundary / fence (My Maps annotation)',
    'Right at trail junction (My Maps annotation)',
    'Right on Springs Trail (My Maps annotation)',
    'Rock outcrop (east)',
    'Rock outcrop (south)',
    'Rock outcrop (west)',
    'Trail Junction (My Maps annotation)',
  ]);
  expect(landmarks.filter((f) => f.properties.landmark_kind === 'waterfall')).toHaveLength(1);
  expect(
    landmarks.find((f) => f.properties.landmark_kind === 'waterfall')!.properties
      .source_annotations,
  ).toEqual([
    legacy.features.find(
      (f: { properties: { name: string } }) => f.properties.name === 'Waterfall',
    ),
  ]);
});
test.each([
  'duplicate',
  'empty',
  'missing-layer',
  'wrong-kind',
  'wrong-geometry',
  'bad-id',
  'provenance',
  'wrong-group',
  'invented-difficulty',
  'open-ring',
  'nonfinite',
  'range',
  'point',
])('rejects %s before persistence', (kind) => {
  const value = structuredClone(snapshot);
  const f = value.features[0]!;
  if (kind === 'duplicate') value.features.push(f);
  if (kind === 'empty') value.features = [];
  if (kind === 'missing-layer')
    value.features = value.features.filter((f) => f.properties.feature_kind !== 'water');
  if (kind === 'wrong-kind') f.properties.feature_kind = 'trail';
  if (kind === 'wrong-geometry') f.geometry = { type: 'Point', coordinates: [-84.48, 33.716] };
  if (kind === 'bad-id') f.id = 'csnp-pdf-water-001';
  if (kind === 'provenance') f.properties.source_sha256 = 'unknown';
  if (kind === 'wrong-group') f.properties.source_group = 'Legend';
  if (kind === 'invented-difficulty') f.properties.difficulty = 'easy';
  if (f.geometry.type === 'Polygon') {
    if (kind === 'open-ring') f.geometry.coordinates[0]!.pop();
    if (kind === 'nonfinite') f.geometry.coordinates[0]![0]![0] = NaN;
    if (kind === 'range') f.geometry.coordinates[0]![0]![0] = 180;
  }
  if (kind === 'point')
    value.features.find((f) => f.geometry.type === 'Point')!.geometry = {
      type: 'Point',
      coordinates: [0, 0],
    };
  expect(() => validatePdfMap(value)).toThrow();
});
const integration = process.env.GIS_INTEGRATION === '1' ? describe : describe.skip;
integration('selected PDF map → PostGIS → public API', () => {
  const url = localDatabaseUrl();
  const app = createApp({ layers: createLayersRepository(() => url) });
  const get = (id: string) => request(app).get(`/api/v1/layers/${id}/features`);
  beforeAll(async () => {
    await ensureUnrelatedLayer(url);
    await importSourceMap(url, legacy);
  });
  test('round-trips all properties, rings, holes and membership through HTTP', async () => {
    const catalog = (await request(app).get('/api/v1/layers')).body.layers;
    for (const { layer, collection } of pdfMapReplacements(snapshot)) {
      expect(catalog).toContainEqual(
        expect.objectContaining({
          layerId: layer.layerId,
          layerType: layer.layerType,
          source: layer.source,
          pillar: null,
          isDemo: false,
        }),
      );
      const result = await get(layer.layerId);
      expect(result.status).toBe(200);
      expect(result.headers['content-type']).toContain('application/geo+json');
      expect(result.body.features).toEqual(
        [...collection.features].sort((a, b) => a.id.localeCompare(b.id)),
      );
    }
    const result = await withDatabase(url, (db) =>
      db.execute(
        sql`SELECT count(*)::int AS count FROM gis_feature WHERE feature_id LIKE 'csnp-pdf-%' AND ST_IsValid(geometry) AND ST_SRID(geometry)=4326`,
      ),
    );
    expect(result.rows[0]).toEqual({ count: 21 });
  });
  test('legacy replay and concurrent imports keep the City boundary and landmarks and retire the draft overlay', async () => {
    const unrelated = (await get(UNRELATED_LAYER)).body;
    await withDatabase(url, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(sql`DELETE FROM gis_feature WHERE layer_id = 'cascade-map-boundary'`);
        await tx.execute(
          sql`INSERT INTO gis_feature (feature_id, layer_id, geometry, properties) VALUES (
            ${archiveBoundary.id}, 'cascade-map-boundary',
            ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(archiveBoundary.geometry)}), 4326),
            ${JSON.stringify(archiveBoundary.properties)}::jsonb
          )`,
        );
        await tx.execute(
          sql`INSERT INTO gis_layer (layer_id, name, description, layer_type, source, is_public)
              VALUES (${retiredBoundaryId}, 'Draft City boundary', 'Draft overlay', 'field_context', 'City', true)`,
        );
        await tx.execute(
          sql`INSERT INTO gis_feature (feature_id, layer_id, geometry)
              VALUES ('draft-city-boundary', ${retiredBoundaryId}, ST_GeomFromText('POINT(0 0)',4326))`,
        );
        await tx.execute(
          sql`INSERT INTO gis_feature (feature_id, layer_id, geometry)
              VALUES ('csnp-pdf-poi-old-building', 'cascade-map-landmarks', ST_GeomFromText('POINT(-84.48 33.717)',4326))`,
        );
      }),
    );
    const landmarkUrl = '/api/v1/layers/cascade-map-landmarks/features';
    for (const suffix of ['', '?bbox=-84.485,33.711,-84.474,33.721']) {
      const result = await request(app).get(landmarkUrl + suffix);
      expect(result.status).toBe(200);
      expect(result.body.features).toHaveLength(13);
      expect(result.body.features).not.toContainEqual(
        expect.objectContaining({ id: 'csnp-pdf-poi-old-building' }),
      );
    }
    await Promise.all([
      importPdfMap(url, snapshot),
      importBoundaryMap(url, boundary),
      importSourceMap(url, legacy),
      importFieldGis(url, 'atlanta-park-boundary', city),
      importOfficialTrails(url, readOfficialTrails()),
    ]);
    expect((await get(retiredBoundaryId)).status).toBe(404);
    expect((await request(app).get('/api/v1/layers')).body.layers).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ layerId: retiredBoundaryId })]),
    );
    for (const { layer, collection } of pdfMapReplacements(snapshot)) {
      expect((await get(layer.layerId)).body.features).toEqual(
        [...collection.features].sort((a, b) => a.id.localeCompare(b.id)),
      );
    }
    expect((await get(UNRELATED_LAYER)).body).toEqual(unrelated);
    expect((await get('cascade-map-trails')).body.features).toEqual(readOfficialTrails().features);
    const stale = await withDatabase(url, (db) =>
      db.execute(sql`SELECT feature_id FROM gis_feature
        WHERE feature_id IN (${archiveBoundary.id}, 'csnp-pdf-poi-old-building')`),
    );
    expect(stale.rows).toEqual([]);
  });
  test('rolls back every context layer and metadata if a late polygon fails topology', async () => {
    const before = await Promise.all(pdfMapLayers.map(async (l) => (await get(l.layerId)).body));
    const invalid = structuredClone(snapshot);
    const building = invalid.features.find((f) => f.properties.feature_kind === 'building')!;
    building.geometry = {
      type: 'Polygon',
      coordinates: [
        [
          [-84.48, 33.716],
          [-84.479, 33.717],
          [-84.479, 33.716],
          [-84.48, 33.717],
          [-84.48, 33.716],
        ],
      ],
    };
    await expect(importPdfMap(url, invalid)).rejects.toThrow();
    expect(await Promise.all(pdfMapLayers.map(async (l) => (await get(l.layerId)).body))).toEqual(
      before,
    );
  });
  test('rolls back trails and all context on a retained annotation identity conflict', async () => {
    const before = (await get('cascade-map-trails')).body;
    const id = 'cascade-map-a5fbda05ca7ec64e'; // Springhouse source annotation
    await withDatabase(url, (db) =>
      db.execute(sql`UPDATE gis_feature SET layer_id=${UNRELATED_LAYER} WHERE feature_id=${id}`),
    );
    try {
      await expect(importSourceMap(url, legacy)).rejects.toThrow();
    } finally {
      await withDatabase(url, (db) =>
        db.execute(sql`DELETE FROM gis_feature WHERE feature_id=${id}`),
      );
      await importSourceMap(url, legacy);
    }
    expect((await get('cascade-map-trails')).body).toEqual(before);
  });
  test('bbox reads and private access apply to every PDF layer', async () => {
    for (const layer of pdfMapLayers) {
      expect(
        (
          await request(app).get(
            `/api/v1/layers/${layer.layerId}/features?bbox=-84.485,33.711,-84.474,33.721`,
          )
        ).body.features.length,
      ).toBeGreaterThan(0);
      expect(
        (await request(app).get(`/api/v1/layers/${layer.layerId}/features?bbox=0,0,1,1`)).body
          .features,
      ).toEqual([]);
      await withDatabase(url, (db) =>
        db.execute(sql`UPDATE gis_layer SET is_public=false WHERE layer_id=${layer.layerId}`),
      );
      try {
        expect((await get(layer.layerId)).status).toBe(404);
        expect(
          (await request(app).get('/api/v1/layers')).body.layers.map(
            (l: { layerId: string }) => l.layerId,
          ),
        ).not.toContain(layer.layerId);
      } finally {
        await importPdfMap(url, snapshot);
      }
    }
  });
});
