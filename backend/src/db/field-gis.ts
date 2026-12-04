import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import type { FeatureCollection } from '../modules/gis/types.js';
import { replaceLayers, type ImportLayerSpec } from './gis-import.js';

const cityParkBoundarySlug = 'atlanta-park-boundary';
export const retiredParkBoundaryLayerIds = ['cascade-field-atlanta-park-boundary'] as const;
export const preserveBoundaryLayerId = 'cascade-map-boundary';
const geometryTypes = new Set(['MultiPolygon', 'MultiLineString', 'Point']);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

function position(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)) &&
    value[0] >= -85 &&
    value[0] <= -84 &&
    value[1] >= 33 &&
    value[1] <= 34
  );
}

function line(value: unknown): value is number[][] {
  return Array.isArray(value) && value.length >= 2 && value.every(position);
}

function polygon(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((ring) => {
      if (!line(ring) || ring.length < 4) return false;
      const first = ring[0];
      const last = ring[ring.length - 1];
      return first?.[0] === last?.[0] && first?.[1] === last?.[1];
    })
  );
}

function coordinates(type: string, value: unknown): boolean {
  if (type === 'Point') return position(value);
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    (type === 'MultiLineString' ? value.every(line) : value.every(polygon))
  );
}

/** Validate the bounded import before the transaction touches an existing layer. */
export function parseFieldGis(slugName: string, data: unknown) {
  if (
    !slug.test(slugName) ||
    !record(data) ||
    !record(data.layer) ||
    data.type !== 'FeatureCollection' ||
    !Array.isArray(data.features) ||
    data.features.length === 0 ||
    data.features.length > 3000
  ) {
    throw new Error('Invalid field GIS collection');
  }
  const { name, description, source, geometryType } = data.layer;
  if (
    !text(name, 120) ||
    !text(description, 500) ||
    !text(source, 500) ||
    typeof geometryType !== 'string' ||
    !geometryTypes.has(geometryType)
  ) {
    throw new Error('Invalid field GIS metadata');
  }

  const isPreserveBoundary = slugName === cityParkBoundarySlug;
  if (isPreserveBoundary && (geometryType !== 'MultiPolygon' || data.features.length !== 1)) {
    throw new Error('Invalid City park boundary snapshot');
  }
  const layerId = isPreserveBoundary ? preserveBoundaryLayerId : `cascade-field-${slugName}`;
  const features: FeatureCollection['features'] = [];
  for (const feature of data.features) {
    if (
      !record(feature) ||
      feature.type !== 'Feature' ||
      !text(feature.id, 160) ||
      !record(feature.geometry) ||
      feature.geometry.type !== geometryType ||
      !coordinates(geometryType, feature.geometry.coordinates) ||
      !record(feature.properties)
    ) {
      throw new Error('Invalid field GIS feature');
    }
    const { name, description, color, opacity, map_label, line_style } = feature.properties;
    if (
      !text(name, 160) ||
      !text(description, 500) ||
      typeof color !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(color) ||
      typeof opacity !== 'number' ||
      !Number.isFinite(opacity) ||
      opacity < 0 ||
      opacity > 0.65 ||
      !(map_label === '' || text(map_label, 80)) ||
      (line_style !== undefined && line_style !== 'dashed')
    ) {
      throw new Error('Invalid field GIS feature properties');
    }
    features.push({
      type: 'Feature',
      id: `${layerId}/${feature.id}`,
      geometry: feature.geometry as FeatureCollection['features'][number]['geometry'],
      properties: isPreserveBoundary
        ? { feature_kind: 'boundary', boundary_kind: 'preserve', name, description, isDemo: false }
        : {
            feature_kind: 'field_context',
            name,
            description,
            color,
            opacity,
            map_label,
            ...(line_style === 'dashed' ? { line_style } : {}),
          },
    });
  }
  const layer: ImportLayerSpec = {
    layerId,
    name,
    description,
    source,
    layerType: isPreserveBoundary ? 'boundary' : 'field_context',
    geometryType: geometryType as ImportLayerSpec['geometryType'],
  };
  const collection: FeatureCollection = { type: 'FeatureCollection', features };
  return { layer, collection };
}

export function readCityParkBoundary() {
  const snapshot = readFileSync(
    new URL('../../../data/field-gis/atlanta-park-boundary.geojson', import.meta.url),
    'utf8',
  );
  return parseFieldGis(cityParkBoundarySlug, JSON.parse(snapshot));
}

export async function importFieldGis(connection: string, slugName: string, data: unknown) {
  const replacement = parseFieldGis(slugName, data);
  if (slugName === cityParkBoundarySlug) {
    await replaceLayers(connection, 2, [replacement], retiredParkBoundaryLayerIds);
  } else {
    await replaceLayers(connection, 5, [replacement]);
  }
}
