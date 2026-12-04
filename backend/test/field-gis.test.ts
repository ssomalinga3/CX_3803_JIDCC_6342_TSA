import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { parseFieldGis, readCityParkBoundary } from '../src/db/field-gis.js';

const layer = {
  name: 'City park boundaries',
  description: 'City planning reference.',
  source: 'City of Atlanta Parks GIS',
  geometryType: 'Point',
};

function snapshot() {
  return {
    type: 'FeatureCollection',
    layer: { ...layer },
    features: [
      {
        type: 'Feature',
        id: 'park',
        geometry: { type: 'Point', coordinates: [-84.48, 33.72] },
        properties: {
          name: 'Park',
          description: 'Test feature.',
          color: '#123456',
          opacity: 0.3,
          map_label: '',
          owner: 'Private data to discard',
        },
      },
    ],
  };
}

test('namespaces public field GIS IDs and preserves only reviewed display fields', () => {
  const parsed = parseFieldGis('atlanta-parks', snapshot());
  expect(parsed.layer).toMatchObject({
    layerId: 'cascade-field-atlanta-parks',
    layerType: 'field_context',
  });
  expect(parsed.collection.features[0]).toMatchObject({
    id: 'cascade-field-atlanta-parks/park',
    properties: { name: 'Park', feature_kind: 'field_context' },
  });
  expect(parsed.collection.features[0]?.properties).not.toHaveProperty('owner');
});

test('rejects a mismatched or invalid geometry, invalid paint and empty input', () => {
  const outside = snapshot();
  outside.features[0]!.geometry.coordinates = [33.72, -84.48];
  const wrongType = snapshot();
  wrongType.layer.geometryType = 'MultiPolygon';
  const invalidPaint = snapshot();
  invalidPaint.features[0]!.properties.color = 'red';
  expect(() => parseFieldGis('parks', outside)).toThrow('Invalid field GIS feature');
  expect(() => parseFieldGis('parks', wrongType)).toThrow('Invalid field GIS feature');
  expect(() => parseFieldGis('parks', invalidPaint)).toThrow(
    'Invalid field GIS feature properties',
  );
  expect(() => parseFieldGis('parks', { ...snapshot(), features: [] })).toThrow(
    'Invalid field GIS collection',
  );
});

test('publishes the City snapshot as the existing preserve layer using its existing style', () => {
  const { layer, collection } = readCityParkBoundary();
  expect(layer).toMatchObject({
    layerId: 'cascade-map-boundary',
    layerType: 'boundary',
    geometryType: 'MultiPolygon',
    source: expect.stringContaining('City of Atlanta Parks GIS'),
  });
  expect(collection.features).toHaveLength(1);
  expect(collection.features[0]?.properties).toMatchObject({
    feature_kind: 'boundary',
    boundary_kind: 'preserve',
    isDemo: false,
  });
  expect(collection.features[0]?.properties).not.toHaveProperty('color');
  expect(() => parseFieldGis('atlanta-park-boundary', snapshot())).toThrow(
    'Invalid City park boundary snapshot',
  );
});

test('keeps both planning units intersecting the preserve in the source snapshot', () => {
  const extract = JSON.parse(
    readFileSync(new URL('../../data/field-gis/atlanta-npu.geojson', import.meta.url), 'utf8'),
  );
  const { layer, collection } = parseFieldGis('atlanta-npu', extract);
  expect(layer).toMatchObject({
    layerId: 'cascade-field-atlanta-npu',
    layerType: 'field_context',
    geometryType: 'MultiPolygon',
  });
  expect(collection.features.map((feature) => feature.properties.name)).toEqual(
    expect.arrayContaining(['NPU I', 'NPU R']),
  );
});

test('imports both public NPS Utoy Creek boundaries with distinct display styles', () => {
  const extract = JSON.parse(
    readFileSync(new URL('../../data/field-gis/utoy-battlefield.geojson', import.meta.url), 'utf8'),
  );
  const { layer, collection } = parseFieldGis('utoy-battlefield', extract);
  expect(layer).toMatchObject({
    layerId: 'cascade-field-utoy-battlefield',
    layerType: 'field_context',
    geometryType: 'MultiPolygon',
    source: expect.stringContaining('National Park Service'),
  });
  expect(collection.features).toEqual([
    expect.objectContaining({
      id: 'cascade-field-utoy-battlefield/ga019-core',
      properties: expect.objectContaining({ name: 'Battlefield core area', opacity: 0.16 }),
    }),
    expect.objectContaining({
      id: 'cascade-field-utoy-battlefield/ga019-study',
      properties: expect.objectContaining({ name: 'Battlefield study area', line_style: 'dashed' }),
    }),
  ]);
  expect(collection.features[0]?.properties).not.toHaveProperty('line_style');
  extract.features[1].properties.line_style = 'unrecognized';
  expect(() => parseFieldGis('utoy-battlefield', extract)).toThrow(
    'Invalid field GIS feature properties',
  );
});
