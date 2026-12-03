import { collection, layer } from './fixtures/gis';

import {
  assembleGisSnapshot,
  apiBaseUrl,
  assembleGisSnapshot,
  collectionBounds,
  featureUrl,
  loadPublicGis,
  parseCatalog,
  parseCollection,
} from '@/data/gis';

const mockFetch = jest.fn();
const originalFetch = globalThis.fetch;
beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });

test('loads the catalog and resolves feature URLs against the origin, preserving longitude/latitude', async () => {
  mockFetch
    .mockResolvedValueOnce(response({ layers: [layer] }))
    .mockResolvedValueOnce(response(collection));
  const signal = new AbortController().signal;
  const data = await loadPublicGis('http://localhost:8787/api/v1/', signal);
  expect(mockFetch.mock.calls.map(([url]) => url)).toEqual([
    'http://localhost:8787/api/v1/layers',
    'http://localhost:8787/api/v1/layers/fixture-trails/features',
  ]);
  expect(mockFetch.mock.calls.every(([, options]) => options.signal === signal)).toBe(true);
  expect(data.collection.features[0].id).toBe('fixture-trails/trail-1');
  expect(data.featureLayers.get('fixture-trails/trail-1')).toEqual(layer);
  expect(data.bounds).toEqual([-84.48, 33.72, -84.478, 33.722]);
});

test('drops retired demo layers and demo-flagged features, from the network or a saved cache', async () => {
  const demoLayer = { ...layer, layerId: 'demo-trails', isDemo: true };
  const flagged = {
    ...collection.features[0],
    id: 'flagged',
    properties: { ...collection.features[0].properties, isDemo: true },
  };
  const snapshot = assembleGisSnapshot(
    [demoLayer, layer],
    [collection, { type: 'FeatureCollection', features: [...collection.features, flagged] }],
  );
  expect(snapshot.layers).toEqual([layer]);
  expect(snapshot.collection.features.map((feature) => feature.id)).toEqual([
    'fixture-trails/trail-1',
  ]);
  expect([...snapshot.featureLayers.keys()]).toEqual(['fixture-trails/trail-1']);
  expect(JSON.stringify(snapshot)).not.toMatch(/demo/);
});

test('empty catalogs and feature collections are valid empty results', async () => {
  mockFetch.mockResolvedValueOnce(response({ layers: [] }));
  expect(
    (await loadPublicGis('http://localhost:8787/api/v1', new AbortController().signal)).collection
      .features,
  ).toEqual([]);
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(parseCollection({ type: 'FeatureCollection', features: [] }).features).toEqual([]);
  expect(collectionBounds({ type: 'FeatureCollection', features: [] })).toBeNull();
});

test('rejects ambiguous combined feature IDs rather than attaching another layer provenance', async () => {
  const first = { ...layer, layerId: 'a', featuresUrl: '/api/v1/layers/a/features' };
  const second = { ...layer, layerId: 'a/b', featuresUrl: '/api/v1/layers/a%2Fb/features' };
  mockFetch
    .mockResolvedValueOnce(response({ layers: [first, second] }))
    .mockResolvedValueOnce(
      response({ ...collection, features: [{ ...collection.features[0], id: 'b/c' }] }),
    )
    .mockResolvedValueOnce(
      response({ ...collection, features: [{ ...collection.features[0], id: 'c' }] }),
    );
  await expect(
    loadPublicGis('http://localhost:8787/api/v1', new AbortController().signal),
  ).rejects.toThrow('Ambiguous GIS feature identity');
});

test.each([
  { layers: [layer, layer] },
  { layers: [{ ...layer, isDemo: 'true' }] },
  { layers: [{ ...layer, pillar: 1 }] },
  { layers: [{ ...layer, featuresUrl: null }] },
  [],
])('rejects malformed catalog metadata: %p', (data) => expect(() => parseCatalog(data)).toThrow());

test.each([
  { type: 'Point', coordinates: [33.72, -184.48] },
  { type: 'LineString', coordinates: [[-84.48, 33.72]] },
  { type: 'Point', coordinates: [NaN, 33.72] },
  {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    ],
  },
  { type: 'GeometryCollection', geometries: [{ type: 'Invalid' }] },
])('rejects invalid geometry before native rendering: %p', (geometry) => {
  expect(() =>
    parseCollection({ ...collection, features: [{ ...collection.features[0], geometry }] }),
  ).toThrow();
});

test('rejects duplicate IDs and non-object properties', () => {
  expect(() =>
    parseCollection({ ...collection, features: [...collection.features, ...collection.features] }),
  ).toThrow();
  expect(() =>
    parseCollection({ ...collection, features: [{ ...collection.features[0], properties: [] }] }),
  ).toThrow();
});

test.each([
  'https://other.example/api/v1/layers/fixture-trails/features',
  '//other.example/api/v1/layers/fixture-trails/features',
  '/api/v1/layers/another/features',
  '/api/v1/layers/fixture-trails/features?secret=1',
])('rejects unexpected feature URL: %s', (url) => {
  expect(() =>
    featureUrl(apiBaseUrl('https://api.example/api/v1'), { ...layer, featuresUrl: url }),
  ).toThrow();
});

test('validates all feature URLs before starting feature requests', async () => {
  mockFetch.mockResolvedValueOnce(
    response({
      layers: [layer, { ...layer, layerId: 'bad', featuresUrl: 'https://other.example/' }],
    }),
  );
  await expect(
    loadPublicGis('https://api.example/api/v1', new AbortController().signal),
  ).rejects.toThrow();
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('requires HTTPS outside development and refuses credentials or the wrong base path', () => {
  expect(() => apiBaseUrl('http://localhost:8787/api/v1', false)).toThrow();
  expect(() => apiBaseUrl('https://user:password@api.example/api/v1')).toThrow();
  expect(() => apiBaseUrl('https://api.example/api/v1/layers')).toThrow();
  expect(apiBaseUrl('https://api.example/api/v1', false).origin).toBe('https://api.example');
});

test('a failed layer response rejects the whole snapshot instead of presenting partial success', async () => {
  mockFetch
    .mockResolvedValueOnce(response({ layers: [layer] }))
    .mockResolvedValueOnce(response({}, false));
  await expect(
    loadPublicGis('https://api.example/api/v1', new AbortController().signal),
  ).rejects.toThrow('GIS request failed');
});

test('retains optional field coverage without changing the preserve fit bounds', () => {
  const field = { ...layer, layerId: 'cascade-field-context', layerType: 'field_context' };
  const extended = parseCollection({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: 'station',
        properties: { name: 'Station', feature_kind: 'field_context' },
        geometry: { type: 'Point', coordinates: [-84.55, 33.77] },
      },
    ],
  });

  const snapshot = assembleGisSnapshot([layer, field], [collection, extended]);
  expect(snapshot.bounds).toEqual(collectionBounds(collection));
  expect(snapshot.collection.features).toHaveLength(2);
  expect(snapshot.featureLayers.get('cascade-field-context/station')).toBe(field);
});
