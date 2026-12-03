-- Synthetic demo GIS fixtures (the "Demo area" box, demo trails and demo
-- landmarks) are retired. Remove them from every database; real importers
-- always write is_demo = false, and the API never serves flagged rows.
DELETE FROM "gis_feature" WHERE "layer_id" IN (SELECT "layer_id" FROM "gis_layer" WHERE "is_demo" = true);--> statement-breakpoint
DELETE FROM "gis_feature" WHERE "properties" @> '{"isDemo": true}'::jsonb;--> statement-breakpoint
DELETE FROM "gis_layer" WHERE "is_demo" = true;
