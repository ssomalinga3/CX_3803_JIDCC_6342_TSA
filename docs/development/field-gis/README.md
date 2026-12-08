# Field GIS overlays

The City of Atlanta Parks polygon supplies the existing Preserve boundary layer.
See the [boundary source and verification](atlanta-park-boundary.md). Field overlays
are optional 2D layers in **Choose GIS Layers**. Each has an
independent switch and source attribution. The feature sheet shows its source
and relevant attributes. Initial map framing follows the existing preserve
datasets so regional overlays remain usable without moving the camera away
from the trails. Staff and Researcher can enable any of these public overlays.

[Map details keys](map-keys.md) explains the covered symbols, their source
classifications, and acceptance evidence.

## Local import

Start the local backend and migrate its PostGIS database as described in the
[macOS runbook](../local-startup.md#2-terminal-a-database-and-api) or
[Windows runbook](../windows-android.md#terminal-b-postgis-and-worker).
Both include the full catalog import and verification. To refresh one overlay,
run this from the workspace root:

```sh
pnpm --dir backend db:import:field atlanta-npu
```

The slug maps to a WGS84 GeoJSON file in `data/field-gis/`. This explicit command
validates geometry and display fields, then atomically replaces only the
named layer and its features. Repeat the command to apply an updated extract.
Field snapshots each have a separate layer ID. The City boundary is the
exception and updates the existing `cascade-map-boundary` layer. The selected
source-map import also refreshes it with the project-supplied layers.

The existing mobile GIS snapshot cache stores these public vectors after a
successful refresh. Offline basemap coverage depends on the selected basemap.
The field overlays are planning references. Verify source terms before
production redistribution, and consult the relevant land manager or authority
for work limits, property access, regulatory determinations and site conditions.

## Snapshot format

Each extract is a FeatureCollection with a `layer` object holding its name,
description, agency/source URL and geometry type. A layer uses one geometry
type, stable source-derived IDs, and only the properties needed for maps and
feature details. The import validates the extract and enforces a 1.5 MB file
limit. Field boundaries can opt into `line_style: "dashed"` for an outline with no
fill. Follow the per-layer notes for the source, mapping extent and any
simplification or clipping.

- [Battle of Utoy Creek](utoy-battlefield.md)
