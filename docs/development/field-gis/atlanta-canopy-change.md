# Tree canopy change 2018–2023

Shows 2018–2023 canopy change per study grid cell in percentage points. Green indicates gain and rust indicates loss.

Atlanta public canopy study grid layer 7. The colors and labels use 2023 canopy percentage minus 2018 canopy percentage for cells with both measurements. Differences below 0.5 points in either direction are shown in gray. Cell values describe the entire study cell. The extract contains 90 features. [City of Atlanta / Georgia Tech Urban Tree Canopy Study](https://services2.arcgis.com/I9cUOJUZvdGAJncI/arcgis/rest/services/Canopy_Data_2023_WFL1/FeatureServer/7), accessed 2026-12-03.

In the local PostGIS-backed app, enable **Tree canopy change 2018–2023** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                                | Android 16, API 36                                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-atlanta-canopy-change.jpg) | [Screenshot](../../images/field-gis/android-atlanta-canopy-change.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
