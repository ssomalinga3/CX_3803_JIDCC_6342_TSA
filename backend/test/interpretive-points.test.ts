import {
  interpretiveLayer,
  readInterpretivePoints,
  validateInterpretivePoints,
} from '../src/db/interpretive-points.js';

const point = (overrides: Record<string, unknown> = {}, coordinates = [-84.478, 33.716]) => ({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'csnc-interpretive-test',
      geometry: { type: 'Point', coordinates },
      properties: {
        name: 'Test point',
        feature_kind: 'landmark',
        isDemo: false,
        source_dataset: 'csnc-interpretive-points',
        positioning: 'Test placement',
        sources: ['https://example.org/source'],
        ...overrides,
      },
    },
  ],
});

describe('curated interpretive points', () => {
  it('ships cited, non-demo landmark points inside the preserve', () => {
    const collection = readInterpretivePoints();
    expect(collection.features.map((f) => f.id)).toContain(
      'csnc-interpretive-battle-of-utoy-creek',
    );
    expect(interpretiveLayer).toMatchObject({
      layerType: 'landmark',
      geometryType: 'Point',
      isDemo: false,
    });
    for (const feature of collection.features) {
      expect(feature.properties.isDemo).toBe(false);
      expect(feature.properties.positioning).toEqual(expect.any(String));
    }
  });
  it('accepts a valid point', () => {
    expect(() => validateInterpretivePoints(point())).not.toThrow();
  });
  it.each([
    ['a demo flag', point({ isDemo: true })],
    ['no sources', point({ sources: [] })],
    ['an insecure source', point({ sources: ['http://example.org'] })],
    ['no positioning note', point({ positioning: '' })],
    ['a point outside the preserve', point({}, [-84.47, 33.73])],
    ['a non-finite coordinate', point({}, [NaN, 33.716])],
    ['another dataset', point({ source_dataset: 'csnp-pdf-map' })],
  ])('rejects %s', (_label, collection) => {
    expect(() => validateInterpretivePoints(collection)).toThrow();
  });
});
