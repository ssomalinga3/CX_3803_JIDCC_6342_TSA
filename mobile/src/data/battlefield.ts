import { collectionBounds, type GisSnapshot } from '@/data/gis';

export const BATTLEFIELD_LAYER_ID = 'cascade-field-utoy-battlefield';
export const BATTLE_STORY_ID = 'cascade-interpretive-points/csnc-interpretive-battle-of-utoy-creek';

export function battlefieldBounds(snapshot: GisSnapshot | undefined): GisSnapshot['bounds'] {
  if (!snapshot) return null;
  return collectionBounds({
    type: 'FeatureCollection',
    features: snapshot.collection.features.filter(
      ({ id }) => snapshot.featureLayers.get(id)?.layerId === BATTLEFIELD_LAYER_ID,
    ),
  });
}
