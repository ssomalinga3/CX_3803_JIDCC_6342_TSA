import type { ImageSourcePropType } from 'react-native';

import boilerhouseGlb from '../../assets/models/boilerhouse.glb';
import boilerhouseBake from '../../assets/models/boilerhouse.json';
import type { ModelEnvironment } from './model-viewer-html';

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
  /** Unit vector from the model toward the opening camera, glTF Y-up. */
  viewDirection: readonly [number, number, number];
  /** The baked scene's lights, reflected live by the model's metal. */
  environment?: ModelEnvironment;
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
      viewDirection: boilerhouseBake.viewDirection as [number, number, number],
      environment: boilerhouseBake.environment,
    },
  ],
]);

/** `id` is a snapshot feature ID (`${layerId}/${sourceFeatureId}`, see gis.ts). */
export function featureModel(id: string): FeatureModel | undefined {
  for (const [sourceId, model] of models) if (id.endsWith(`/${sourceId}`)) return model;
}
