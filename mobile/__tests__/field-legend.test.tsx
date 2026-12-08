import { fireEvent, render, screen, userEvent, within } from '@testing-library/react-native';

import PreserveMap from '@/components/preserve-map';
import { LayerSelectionScreen } from '@/components/layer-selection-screen';
import { fieldLegend } from '@/data/field-legend';
import { assembleGisSnapshot, parseCollection, type GisSnapshot } from '@/data/gis';
import { readPublicGisCache } from '@/data/gis-cache';
import { MapGisProvider } from '@/hooks/map-gis-context';
import { layer } from './fixtures/gis';

const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: string) => string;
}>('node:fs');

jest.mock('@/data/gis-cache', () => ({
  readPublicGisCache: jest.fn(),
  savePublicGisCache: jest.fn(),
}));

const slugs = [
  'atlanta-canopy-change',
  'fema-flood-zones',
  'nwi-wetlands',
  'atlanta-streams',
  'ssurgo-soils',
  'utoy-water-quality',
  'utoy-battlefield',
];

function fieldSnapshot(withBaseKeys = false) {
  const layers: GisSnapshot['layers'] = [];
  const collections = slugs.map<GisSnapshot['collection']>((slug) => {
    const source = JSON.parse(readFileSync(`../data/field-gis/${slug}.geojson`, 'utf8'));
    const layerId = `cascade-field-${slug}`;
    layers.push({
      ...layer,
      ...source.layer,
      layerId,
      layerType: 'field_context',
      featuresUrl: `/api/v1/layers/${layerId}/features`,
    });
    const collection = parseCollection(source);
    return {
      ...collection,
      features: collection.features.map((feature) => ({
        ...feature,
        properties: { ...feature.properties, feature_kind: 'field_context' },
      })),
    };
  });
  if (withBaseKeys) {
    for (const [file, layerId, name, layerType] of [
      ['trails', 'cascade-map-trails', 'Trails', 'trail'],
      ['signal', 'cascade-cell-signal', 'Cell-signal observations', 'cell_signal'],
    ]) {
      layers.push({
        ...layer,
        layerId,
        name,
        layerType,
        featuresUrl: `/api/v1/layers/${layerId}/features`,
      });
      collections.push(
        parseCollection(
          JSON.parse(readFileSync(`../data/cascade-springs-gis/${file}.geojson`, 'utf8')),
        ),
      );
    }
  }
  return assembleGisSnapshot(layers, collections);
}

test('bundled field classifications produce compact, deduplicated keys', () => {
  const snapshot = fieldSnapshot();
  const groups = fieldLegend(snapshot);
  expect(groups.map((group) => group.entries.map(({ label }) => label))).toEqual([
    [
      'Gain of 0.5 percentage points or more',
      'Loss of 0.5 percentage points or more',
      'Little change (under 0.5 percentage points)',
    ],
    ['Mapped floodway', '1% annual-chance flood area', '0.2% annual-chance flood area'],
    ['Freshwater wetlands and ponds', 'Riverine habitat'],
    ['Perennial stream', 'Intermittent stream'],
    ['Mapped soil areas'],
    ['Monitoring site with historical records'],
    ['Battlefield core area', 'Battlefield study area'],
  ]);
  expect(
    groups.map((group) => group.entries.reduce((count, entry) => count + entry.symbols.length, 0)),
  ).toEqual([3, 3, 2, 2, 7, 1, 2]);

  // If a publication uses one symbol for multiple classifications, describe
  // those classifications once and keep the exact class in the feature sheet.
  const shared = fieldLegend({
    ...snapshot,
    collection: {
      type: 'FeatureCollection',
      features: snapshot.collection.features.map((feature) =>
        feature.id.startsWith('cascade-field-fema-flood-zones/')
          ? { ...feature, properties: { ...feature.properties, color: '#1e679a' } }
          : feature,
      ),
    },
  })[1];
  expect(shared.entries).toEqual([
    {
      label: 'Mapped floodway / 1% annual-chance flood area / 0.2% annual-chance flood area',
      symbols: [{ type: 'area', color: '#1e679a', opacity: 0.23 }],
    },
  ]);
  expect(shared.note).toBe('Tap a feature for its class.');
});

test('cached field keys follow presets, layer switches and the return from 3D', async () => {
  const snapshot = fieldSnapshot(true);
  const api = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'https://gis.example/api/v1';
  jest.mocked(readPublicGisCache).mockReturnValue({ snapshot, savedAt: 1 });
  const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
  const tree = (chooser: boolean) => (
    <MapGisProvider>
      <PreserveMap />
      {chooser && <LayerSelectionScreen />}
    </MapGisProvider>
  );

  try {
    const view = await render(tree(true));
    const user = userEvent.setup();
    const details = () => within(screen.getByTestId('map-panel-content'));
    const rendered = () =>
      screen.getByTestId('public-gis-source').props.data as GisSnapshot['collection'];
    const toggle = async (index: number, enabled: boolean) => {
      const { name, layerId } = snapshot.layers[index];
      await fireEvent(screen.getByRole('switch', { name: `Show ${name}` }), 'valueChange', enabled);
      expect(rendered().features.some(({ id }) => id.startsWith(`${layerId}/`))).toBe(enabled);
      expect(!!details().queryByRole('header', { name })).toBe(enabled);
    };

    expect(await screen.findByText(/Saved GIS data/)).toBeOnTheScreen();
    expect(rendered().features.every(({ id }) => id.startsWith('cascade-map-trails/'))).toBe(true);
    const selectPreset = (name: string) =>
      user.press(screen.getByRole('radio', { name: `Use ${name} preset` }));
    const soilFeatures = () =>
      rendered().features.filter(({ id }) => id.startsWith('cascade-field-ssurgo-soils/'));

    await selectPreset('Staff');
    expect(soilFeatures()).toHaveLength(0);
    expect(details().queryByText('Mapped soil areas')).not.toBeOnTheScreen();
    await selectPreset('Researcher');
    expect(soilFeatures()).toHaveLength(34);
    expect(details().getByRole('header', { name: 'Soil survey map units' })).toBeOnTheScreen();
    expect(details().getByText('Mapped soil areas')).toBeOnTheScreen();
    expect(details().getByText('Cell-signal classes')).toBeOnTheScreen();
    expect(details().queryByRole('header', { name: 'Atlanta streams' })).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'More layers' }));
    await fireEvent(
      screen.getByRole('switch', { name: 'Show Soil survey map units' }),
      'valueChange',
      false,
    );
    expect(soilFeatures()).toHaveLength(0);
    expect(details().queryByText('Mapped soil areas')).not.toBeOnTheScreen();
    await selectPreset('Researcher');
    expect(soilFeatures()).toHaveLength(34);
    expect(details().getByText('Mapped soil areas')).toBeOnTheScreen();

    await selectPreset('Visitor');
    expect(soilFeatures()).toHaveLength(0);
    expect(details().queryByText('Mapped soil areas')).not.toBeOnTheScreen();
    for (const index of slugs.keys()) await toggle(index, true);
    await fireEvent(
      screen.getByRole('switch', { name: 'Show Cell-signal observations' }),
      'valueChange',
      true,
    );
    expect(details().getByText('Cell-signal classes')).toBeOnTheScreen();
    expect(rendered().features).toHaveLength(snapshot.collection.features.length);

    const areas = details().getAllByTestId('field-area-swatch', { includeHiddenElements: true });
    const areaPaint = screen.getByTestId('gis-field-fill').props.paint;
    expect(areaPaint['fill-color']).toEqual(['get', 'color']);
    expect(areaPaint['fill-opacity']).toEqual(['get', 'opacity']);
    expect(areas).toHaveLength(16);
    expect(areas[0]).toHaveStyle({ borderColor: '#14764f' });
    expect(areas[0].children[0]).toHaveStyle({ backgroundColor: '#14764f', opacity: 0.25 });

    const linePaint = screen.getByTestId('gis-field-lines').props.paint;
    const lines = details().getAllByTestId('field-line-swatch', { includeHiddenElements: true });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveStyle({ backgroundColor: '#167fad', height: linePaint['line-width'] });

    const dashPaint = screen.getByTestId('gis-field-dashed-lines').props.paint;
    const dash = details().getByTestId('field-dashed-line-swatch', { includeHiddenElements: true });
    expect(dash).toHaveStyle({ gap: dashPaint['line-dasharray'][1] * dashPaint['line-width'] });
    expect(dash.children[0]).toHaveStyle({
      backgroundColor: '#88552d',
      height: dashPaint['line-width'],
      width: dashPaint['line-dasharray'][0] * dashPaint['line-width'],
    });

    const pointPaint = screen.getByTestId('gis-field-points').props.paint;
    const radius = pointPaint['circle-radius'] + pointPaint['circle-stroke-width'];
    expect(
      details().getByTestId('field-point-swatch', { includeHiddenElements: true }),
    ).toHaveStyle({
      backgroundColor: '#a63773',
      width: radius * 2,
      height: radius * 2,
      borderRadius: radius,
      borderColor: pointPaint['circle-stroke-color'],
      borderWidth: pointPaint['circle-stroke-width'],
    });

    await user.press(screen.getByRole('radio', { name: 'Use 3D terrain map' }));
    await view.rerender(tree(false));
    expect(screen.getByText(/3D terrain · .*trail sections/)).toBeOnTheScreen();
    expect(details().getByText('Trail colors')).toBeOnTheScreen();
    expect(details().queryByText('Cell-signal classes')).not.toBeOnTheScreen();
    for (const { name } of snapshot.layers.slice(0, slugs.length)) {
      expect(details().queryByRole('header', { name })).not.toBeOnTheScreen();
    }
    expect(screen.queryByTestId('public-gis-source')).not.toBeOnTheScreen();

    await view.rerender(tree(true));
    await user.press(screen.getByRole('radio', { name: 'Use 2D map' }));
    expect(rendered().features).toHaveLength(snapshot.collection.features.length);
    for (const { name } of snapshot.layers.slice(0, slugs.length)) {
      expect(details().getByRole('header', { name })).toBeOnTheScreen();
    }
    await user.press(screen.getByRole('button', { name: 'More layers' }));
    for (const index of slugs.keys()) await toggle(index, false);
    for (const name of ['Trails', 'Cell-signal observations']) {
      await fireEvent(screen.getByRole('switch', { name: `Show ${name}` }), 'valueChange', false);
    }
    expect(details().queryByText('Trail colors')).not.toBeOnTheScreen();
    expect(details().queryByText('Cell-signal classes')).not.toBeOnTheScreen();
    expect(rendered().features).toEqual([]);
    expect(details().getByText(/All GIS layers are hidden/)).toBeOnTheScreen();
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    fetch.mockRestore();
    jest.mocked(readPublicGisCache).mockReset();
    if (api === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = api;
  }
});
