# City park boundary

Adds a solid teal City inventory line around Cascade Springs. The dashed trail-map boundary was turned off for these views so the City outline is visible.

City Parks layer 26, selected by the published preserve name. The City GIS outline and existing trail-map outline closely align. The extract contains 1 feature. [City of Atlanta Parks GIS](https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer/26), accessed 2026-12-02.

In the local PostGIS-backed app, enable **City park boundary** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                                | Android 16, API 36                                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-atlanta-park-boundary.jpg) | [Screenshot](../../images/field-gis/android-atlanta-park-boundary.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
