import { BATTLEFIELD_LAYER_ID } from '@/data/battlefield';
import type { GisSnapshot } from '@/data/gis';

const color: ['get', 'color'] = ['get', 'color'];
const opacity: ['get', 'opacity'] = ['get', 'opacity'];
const line = { 'line-color': color, 'line-width': 2 };

export const fieldPaint = {
  area: { 'fill-color': color, 'fill-opacity': opacity },
  line,
  dashedLine: { ...line, 'line-dasharray': [3, 2] },
  point: {
    'circle-color': color,
    'circle-radius': 6,
    'circle-stroke-color': '#fff',
    'circle-stroke-width': 2,
  },
};

type FieldProperties = GisSnapshot['collection']['features'][number]['properties'];
type LegendClass = { label: string; matches?: (properties: FieldProperties) => boolean };
type LayerKey = { classes: LegendClass[]; note?: string };

const keys = new Map<string, LayerKey>([
  [
    'cascade-field-atlanta-canopy-change',
    {
      // The published color encodes the threshold before map labels are rounded.
      classes: [
        { label: 'Gain of 0.5 percentage points or more', matches: (p) => p.color === '#14764f' },
        { label: 'Loss of 0.5 percentage points or more', matches: (p) => p.color === '#a45135' },
        {
          label: 'Little change (under 0.5 percentage points)',
          matches: (p) => p.color === '#68756a',
        },
      ],
    },
  ],
  [
    'cascade-field-fema-flood-zones',
    {
      classes: [
        { label: 'Mapped floodway', matches: (p) => p.name === 'Mapped floodway' },
        {
          label: '1% annual-chance flood area',
          matches: (p) => p.name === '1% annual-chance flood zone',
        },
        {
          label: '0.2% annual-chance flood area',
          matches: (p) => p.name === '0.2% annual-chance flood zone',
        },
      ],
    },
  ],
  [
    'cascade-field-nwi-wetlands',
    {
      classes: [
        {
          label: 'Freshwater wetlands and ponds',
          matches: (p) => typeof p.name === 'string' && p.name.startsWith('Freshwater '),
        },
        {
          label: 'Riverine habitat',
          matches: (p) => typeof p.name === 'string' && p.name.startsWith('Riverine ·'),
        },
      ],
      note: 'Tap an area for its inventory class.',
    },
  ],
  [
    'cascade-field-atlanta-streams',
    {
      classes: [
        {
          label: 'Perennial stream',
          matches: (p) =>
            typeof p.description === 'string' && p.description.startsWith('Perennial stream '),
        },
        {
          label: 'Intermittent stream',
          matches: (p) =>
            typeof p.description === 'string' && p.description.startsWith('Intermittent stream '),
        },
      ],
    },
  ],
  [
    'cascade-field-ssurgo-soils',
    { classes: [{ label: 'Mapped soil areas' }], note: 'Tap an area for its soil unit and code.' },
  ],
  [
    'cascade-field-utoy-water-quality',
    { classes: [{ label: 'Monitoring site with historical records' }] },
  ],
  [
    BATTLEFIELD_LAYER_ID,
    {
      classes: [
        { label: 'Battlefield core area', matches: (p) => p.name === 'Battlefield core area' },
        { label: 'Battlefield study area', matches: (p) => p.line_style === 'dashed' },
      ],
    },
  ],
]);

export type FieldSymbol =
  | { type: 'area'; color: string; opacity: number }
  | { type: 'line' | 'dashedLine' | 'point'; color: string };

export type FieldLegendGroup = {
  id: string;
  name: string;
  note?: string;
  entries: { label: string; symbols: FieldSymbol[] }[];
};

function renderedSymbol(
  feature: GisSnapshot['collection']['features'][number],
): FieldSymbol | undefined {
  const { properties, geometry } = feature;
  const color = properties[fieldPaint.line['line-color'][1]];
  if (
    properties.feature_kind !== 'field_context' ||
    typeof color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(color)
  )
    return;
  const normalizedColor = color.toLowerCase();

  switch (geometry.type) {
    case 'Point':
    case 'MultiPoint':
      return { type: 'point', color: normalizedColor };
    case 'LineString':
    case 'MultiLineString':
      return {
        type: properties.line_style === 'dashed' ? 'dashedLine' : 'line',
        color: normalizedColor,
      };
    case 'Polygon':
    case 'MultiPolygon': {
      if (properties.line_style === 'dashed') return { type: 'dashedLine', color: normalizedColor };
      const opacity = properties[fieldPaint.area['fill-opacity'][1]];
      if (typeof opacity === 'number' && opacity >= 0 && opacity <= 1) {
        return { type: 'area', color: normalizedColor, opacity };
      }
    }
  }
}

export function fieldLegend(snapshot: GisSnapshot): FieldLegendGroup[] {
  const symbolsByLayer = new Map<
    string,
    Map<string, { symbol: FieldSymbol; classes: Set<number> }>
  >();
  for (const feature of snapshot.collection.features) {
    const layer = snapshot.featureLayers.get(feature.id);
    if (layer?.layerType !== 'field_context') continue;
    const key = keys.get(layer.layerId);
    if (!key) continue;
    const symbol = renderedSymbol(feature);
    if (!symbol) continue;

    let layerSymbols = symbolsByLayer.get(layer.layerId);
    if (!layerSymbols) {
      layerSymbols = new Map();
      symbolsByLayer.set(layer.layerId, layerSymbols);
    }
    const style = JSON.stringify(symbol);
    let entry = layerSymbols.get(style);
    if (!entry) {
      entry = { symbol, classes: new Set() };
      layerSymbols.set(style, entry);
    }
    const index = key.classes.findIndex(({ matches }) => !matches || matches(feature.properties));
    entry.classes.add(index < 0 ? key.classes.length : index);
  }

  return snapshot.layers.flatMap(({ layerId, name }) => {
    const layerSymbols = symbolsByLayer.get(layerId);
    const key = keys.get(layerId);
    if (!layerSymbols || !key) return [];

    // Shared styles get one row. Multiple colors with the same meaning can
    // share a label, such as the soil palette used to distinguish nearby areas.
    const rows = new Map<string, { order: number; symbols: FieldSymbol[] }>();
    let shared = false;
    for (const { symbol, classes } of layerSymbols.values()) {
      const indexes = [...classes].sort((a, b) => a - b);
      shared ||= indexes.length > 1 || classes.has(key.classes.length);
      const label = indexes
        .map((index) => key.classes[index]?.label ?? 'Other mapped feature')
        .join(' / ');
      const row = rows.get(label);
      if (row) row.symbols.push(symbol);
      else rows.set(label, { order: indexes[0], symbols: [symbol] });
    }
    const entries = [...rows]
      .sort(([, a], [, b]) => a.order - b.order)
      .map(([label, { symbols }]) => ({ label, symbols }));
    return [
      {
        id: layerId,
        name,
        entries,
        note: key.note ?? (shared ? 'Tap a feature for its class.' : undefined),
      },
    ];
  });
}
