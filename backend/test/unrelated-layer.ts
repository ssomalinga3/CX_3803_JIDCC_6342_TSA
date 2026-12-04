import { sql } from 'drizzle-orm';
import { withDatabase } from '../src/db/client.js';

/**
 * A public, non-demo layer that no importer owns. Import tests use it to check
 * that replacing the selected source layers leaves unrelated data intact.
 */
export const UNRELATED_LAYER = 'test-unrelated-boundary';

export async function ensureUnrelatedLayer(url: string): Promise<void> {
  await withDatabase(url, async (db) => {
    await db.execute(sql`
      INSERT INTO gis_layer (layer_id, name, description, layer_type, source, is_public)
      VALUES (${UNRELATED_LAYER}, 'Unrelated test boundary', 'Test fixture', 'boundary', 'test', true)
      ON CONFLICT (layer_id) DO NOTHING`);
    await db.execute(sql`
      INSERT INTO gis_feature (feature_id, layer_id, geometry, properties)
      VALUES ('test-unrelated-area', ${UNRELATED_LAYER},
        ST_GeomFromText('POLYGON((-84.49 33.70, -84.488 33.70, -84.488 33.702, -84.49 33.70))', 4326),
        '{"name": "Unrelated test area"}'::jsonb)
      ON CONFLICT (feature_id) DO NOTHING`);
  });
}
