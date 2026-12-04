import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import type { FeatureCollection } from '../modules/gis/types.js';
import type { ImportLayerSpec } from './gis-import.js';

/**
 * Curated interpretive points: places a visitor story describes that the
 * supplied trail map does not mark. Each records its sources and how it was
 * positioned. See data/cascade-springs-gis/INTERPRETIVE-POINTS.md.
 */
export const interpretiveLayer: ImportLayerSpec = {
  layerId: 'cascade-interpretive-points',
  name: 'Cascade Springs interpretive points',
  // Shown with the other landmarks, including in the Visitor preset.
  layerType: 'landmark',
  geometryType: 'Point',
  description:
    'Curated points for visitor stories that the supplied trail map does not mark. Positions are approximate; see each point for how it was placed.',
  source:
    'Curated from cited historical sources (data/cascade-springs-gis/interpretive-points.geojson)',
  isDemo: false,
};

const required = ['name', 'positioning', 'source_dataset'] as const;
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Points must sit inside the preserve viewport and cite at least one https source. */
export function validateInterpretivePoints(value: unknown): FeatureCollection {
  if (!object(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features))
    throw new Error('Invalid interpretive points');
  const ids = new Set<string>();
  for (const f of value.features) {
    if (
      !object(f) ||
      f.type !== 'Feature' ||
      typeof f.id !== 'string' ||
      !f.id.startsWith('csnc-interpretive-') ||
      ids.has(f.id) ||
      !object(f.properties) ||
      !object(f.geometry) ||
      f.geometry.type !== 'Point' ||
      !Array.isArray(f.geometry.coordinates)
    )
      throw new Error('Invalid interpretive point');
    ids.add(f.id);
    const [lon, lat] = f.geometry.coordinates as unknown[];
    const p = f.properties;
    if (
      f.geometry.coordinates.length !== 2 ||
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -84.48438 ||
      lon > -84.47411 ||
      lat < 33.71162 ||
      lat > 33.72052 ||
      !required.every((key) => typeof p[key] === 'string' && p[key] !== '') ||
      p.source_dataset !== 'csnc-interpretive-points' ||
      p.feature_kind !== 'landmark' ||
      p.isDemo !== false ||
      !Array.isArray(p.sources) ||
      !p.sources.length ||
      !p.sources.every((s) => typeof s === 'string' && s.startsWith('https://'))
    )
      throw new Error('Invalid interpretive point properties');
  }
  return value as unknown as FeatureCollection;
}

export function readInterpretivePoints(): FeatureCollection {
  return validateInterpretivePoints(
    JSON.parse(
      readFileSync(
        new URL('../../../data/cascade-springs-gis/interpretive-points.geojson', import.meta.url),
        'utf8',
      ),
    ),
  );
}
