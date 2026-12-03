# Atlanta city limits

Shows the Atlanta municipal edge in blue west and south of the preserve at neighborhood scale.

City Limits layer 1. The public Atlanta polygon is retained in full so an extract extent never appears as a city line. The extract contains 1 feature. [City of Atlanta Department of City Planning](https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer/1), accessed 2026-12-03.

In the local PostGIS-backed app, enable **Atlanta city limits** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                              | Android 16, API 36                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-atlanta-city-limits.jpg) | [Screenshot](../../images/field-gis/android-atlanta-city-limits.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
