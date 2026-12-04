# Cascade Springs interpretive points

The Battle of Utoy Creek pin gives visitors an entry point to the history of
the area. The app bundles story text and two maps. Its Map details preserve the
placement note from [the GeoJSON](interpretive-points.geojson).

## Placement and provenance

The point uses the public Google Maps place identified by
[plus code PG8F+H8](https://plus.codes/865QPG8F+H8), about 20 m from the supplied
Battle Ridge Trail. The location is interpretive, not a surveyed battle line
or earthwork. Confirm the placement and visible earthwork descriptions with
the Conservancy or a local historian. The [NPS battle record](https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=GA019)
and the [1864 Library of Congress map](https://www.loc.gov/resource/g3924a.cws00039/)
provide historical context. The [story record](../../docs/development/poi-stories.md)
lists the credits for the bundled map images.

## Import and public API

From the repository root, run `pnpm --dir backend db:import:source` against
the intended local database after migrations. It replaces
`cascade-interpretive-points` in the same transaction as the other selected
source layers. This public landmark layer appears in the Visitor preset. Check
`GET /api/v1/layers/cascade-interpretive-points/features` for
`csnc-interpretive-battle-of-utoy-creek` and its `positioning` property.
