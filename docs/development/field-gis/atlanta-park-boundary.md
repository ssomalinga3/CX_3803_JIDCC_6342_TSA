# Cascade Springs preserve boundary

The City of Atlanta Parks inventory polygon replaces the PDF-derived outline in
the existing **Cascade Springs preserve boundary** layer. It retains the layer ID
`cascade-map-boundary` and the dashed purple styling. The City polygon overlaps
99.84% of the combined footprint of the two sources. Approximately 0.20 acres
fall within only one polygon. The City inventory is a planning reference.
[City of Atlanta Parks GIS](https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer/26), accessed 2026-12-02.

The full source import, PDF context import and legacy boundary import all select
the City polygon. The boundary-only command is
`pnpm --dir backend db:import:field atlanta-park-boundary`.
After the reviewed import is applied to the target database, the existing
catalog entry uses the City source. Clients with a saved GIS snapshot receive
the change on their next successful refresh.

| iPhone 17, iOS 26.3                                                | Android 16, API 36                                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-atlanta-park-boundary.jpg) | [Screenshot](../../images/field-gis/android-atlanta-park-boundary.jpg) |

The screenshots use the installed development clients, a disposable
PostGIS-backed Worker, and the USGS Topographic basemap.
