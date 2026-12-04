export const cascadeLandmarksLayerId = 'cascade-map-landmarks';

// Keep the original records in the GIS source archive. Use stable IDs so the
// import, public API and older mobile snapshots omit the same pins.
const retiredLandmarkIds = new Set([
  'cascade-map-f7087c4bcce5c2a6', // Right at trail junction
  'cascade-map-8845ea7bb151b987', // Left on Terrace Trail
  'cascade-map-6f880ce21f4df6fe', // Right on Springs Trail
  'cascade-map-8d43bad44cfa5fc6', // Trail Junction
  'cascade-map-cda787c193937bd9', // Park boundary / fence
  'csnp-pdf-poi-rock-west',
  'csnp-pdf-poi-rock-east',
  'csnp-pdf-poi-rock-south',
  'csnp-pdf-poi-old-building',
]);

export function isRetiredLandmark(layerId: string, featureId: string): boolean {
  return layerId === cascadeLandmarksLayerId && retiredLandmarkIds.has(featureId);
}
