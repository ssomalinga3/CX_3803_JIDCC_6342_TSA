# Mapped flood zones

Highlights the mapped floodway and annual-chance flood areas along the creek at the southwest edge.

Atlanta Department of City Planning FEMA reference layer. Published classifications were retained and clipped to the review window, west −84.493, south 33.704, east −84.465, north 33.731. This is the City reference copy. Confirm effective mapping with FEMA before relying on it for decisions. The extract contains 41 features. [City of Atlanta FEMA reference GIS](https://gis.atlantaga.gov/dpcd/rest/services/ReferenceData/ReferenceData/MapServer/1), accessed 2026-12-03.

In the local PostGIS-backed app, enable **Mapped flood zones** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                           | Android 16, API 36                                                |
| ------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-fema-flood-zones.jpg) | [Screenshot](../../images/field-gis/android-fema-flood-zones.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
