import type { SymbolLayerProps } from '@maplibre/maplibre-react-native';
import type { ImageRequireSource } from 'react-native';

import { featureModel, modelMarkerImages, modelMarkerStyle } from '@/data/feature-models';

/** A MapLibre style expression. */
type Expression = Extract<NonNullable<SymbolLayerProps['layout']>['icon-image'], unknown[]>;

/**
 * Round photo badges for points whose story has a photo but no 3D model. Each
 * is a thumbnail of one of the story's images, made with
 * tools/model-orbit/make_marker.py like the model badges. Keyed by the stable
 * source feature ID; feature-stories.test.ts checks every photo story has one.
 */
const photoMarkers = new Map<string, ImageRequireSource>([
  ['csnp-pdf-poi-waterfall', require('../../assets/poi-markers/cascade-falls-marker.png')],
  ['csnp-pdf-poi-wildlife-frog-pond', require('../../assets/poi-markers/frog-pond-marker.png')],
  [
    'csnc-interpretive-battle-of-utoy-creek',
    require('../../assets/poi-markers/utoy-creek-marker.png'),
  ],
]);

const photoImage = (sourceId: string) => `photo-marker:${sourceId}`;

/** Source IDs with a photo badge. */
export const photoMarkerIds: readonly string[] = [...photoMarkers.keys()];

/** Every badge image, keyed by style image name, for MapLibre's `Images`. */
export const mapMarkerImages: Record<string, ImageRequireSource> = {
  ...modelMarkerImages,
  ...Object.fromEntries([...photoMarkers].map(([id, image]) => [photoImage(id), image])),
};

/**
 * Map style pieces for every badge among `featureIds` (snapshot IDs): a 3D
 * model badge where the point has a model, otherwise a photo badge where its
 * story has a photo. Points without either keep the plain dot.
 */
export function mapMarkerStyle(featureIds: readonly string[]) {
  const models = modelMarkerStyle(featureIds);
  const pairs = featureIds.flatMap((id) => {
    if (featureModel(id)) return [];
    for (const sourceId of photoMarkers.keys())
      if (id.endsWith(`/${sourceId}`)) return [id, photoImage(sourceId)];
    return [];
  });
  const photoIds = pairs.filter((_, i) => i % 2 === 0);
  const ids = [...models.ids, ...photoIds];
  const modelPairs = Array.isArray(models.image) ? models.image.slice(2, -1) : [];
  const all = [...modelPairs, ...pairs];
  return {
    /** Selects the features with a badge; negate it to leave them out. */
    filter: ['in', ['id'], ['literal', ids]] as Expression,
    image: (all.length ? ['match', ['id'], ...all, ''] : '') as Expression | string,
    ids,
  };
}
