import type { SymbolLayerProps } from '@maplibre/maplibre-react-native';
import type { ImageRequireSource, ImageSourcePropType } from 'react-native';

import boilerhouseGlb from '../../assets/models/boilerhouse.glb';
import boilerhouseBake from '../../assets/models/boilerhouse.json';
import springhouseGlb from '../../assets/models/springhouse.glb';
import springhouseBake from '../../assets/models/springhouse.json';
import springhouseWaterGlb from '../../assets/models/springhouse-water.glb';
import type { ModelEnvironment, PosterFraming } from './model-viewer-html';

/**
 * A baked 3D model shown in a feature's detail sheet. The `.glb` (geometry and
 * pre-lit textures) and the poster still come from tools/model-orbit/bake_model.py.
 */
export type FeatureModel = {
  label: string;
  /** Metro asset module for the `.glb` file. */
  glb: number;
  /** Transparent still from the same camera, shown while the model loads. */
  poster: ImageSourcePropType;
  posterAspectRatio: number;
  /** Where the model sits in the poster; the 3D view opens framed the same way. */
  posterFraming?: PosterFraming;
  /** Looping water animation (morph targets), drawn live over the baked model. */
  water?: { glb: number; duration: number; startTime?: number };
  /** Unit vector from the model toward the opening camera, glTF Y-up. */
  viewDirection: readonly [number, number, number];
  /** The baked scene's lights, reflected live by the model's metal. */
  environment?: ModelEnvironment;
  /**
   * Round map badge with a miniature of the model, drawn in place of the
   * feature's plain landmark dot so features with a 3D view stand out.
   */
  marker: ImageRequireSource;
};

// Keyed by the stable source feature ID from data/cascade-springs-gis.
const models = new Map<string, FeatureModel>([
  [
    'csnp-pdf-poi-boilerhouse',
    {
      label: '3D model of the Kewanee boiler and boilerhouse ruins',
      glb: boilerhouseGlb,
      poster: require('../../assets/models/boilerhouse-poster.webp'),
      posterAspectRatio: boilerhouseBake.poster.aspect,
      posterFraming: boilerhouseBake.poster,
      viewDirection: boilerhouseBake.viewDirection as [number, number, number],
      environment: boilerhouseBake.environment,
      marker: require('../../assets/models/boilerhouse-marker.png'),
    },
  ],
  [
    // The preserve has two springs. The springhouse stands over the one
    // nearer the boilerhouse: the "Spring" annotation, about 115 m from it
    // ("Frog Pond / Spring" is the other, about 144 m away).
    'cascade-map-a5fbda05ca7ec64e',
    {
      label: '3D model of the stone springhouse and its approach steps',
      glb: springhouseGlb,
      poster: require('../../assets/models/springhouse-poster.webp'),
      posterAspectRatio: springhouseBake.poster.aspect,
      posterFraming: springhouseBake.poster,
      water: {
        glb: springhouseWaterGlb,
        // Starts from the beginning of the loop: the poster has no water, so
        // the stream and pool appear once the 3D view has loaded.
        duration: springhouseBake.water.duration,
      },
      viewDirection: springhouseBake.viewDirection as [number, number, number],
      environment: springhouseBake.environment,
      marker: require('../../assets/models/springhouse-marker.png'),
    },
  ],
]);

/** `id` is a snapshot feature ID (`${layerId}/${sourceFeatureId}`, see gis.ts). */
export function featureModel(id: string): FeatureModel | undefined {
  for (const [sourceId, model] of models) if (id.endsWith(`/${sourceId}`)) return model;
}

/** A MapLibre style expression. */
type Expression = Extract<NonNullable<SymbolLayerProps['layout']>['icon-image'], unknown[]>;

/** Map style image name for a model's marker badge. */
const markerImage = (sourceId: string) => `model-marker:${sourceId}`;

/** Every model's marker badge, keyed by style image name, for MapLibre's `Images`. */
export const modelMarkerImages: Record<string, ImageRequireSource> = Object.fromEntries(
  [...models].map(([sourceId, model]) => [markerImage(sourceId), model.marker]),
);

/**
 * Map style pieces for the badges of the features in `featureIds` (snapshot
 * IDs) that have a model: a filter selecting them and the image each one uses.
 */
export function modelMarkerStyle(featureIds: readonly string[]) {
  const pairs = featureIds.flatMap((id) => {
    for (const sourceId of models.keys())
      if (id.endsWith(`/${sourceId}`)) return [id, markerImage(sourceId)];
    return [];
  });
  const ids = pairs.filter((_, i) => i % 2 === 0);
  return {
    /** Selects the features with a badge; negate it to leave them out. */
    filter: ['in', ['id'], ['literal', ids]] as Expression,
    image: (pairs.length ? ['match', ['id'], ...pairs, ''] : '') as Expression | string,
    ids,
  };
}
