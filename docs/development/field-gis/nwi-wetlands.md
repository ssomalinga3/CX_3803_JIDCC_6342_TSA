# Mapped wetlands and riverine habitat

Adds mapped riverine and wetland polygons along the creek corridor and adjacent land.

USFWS National Wetlands Inventory. Intersecting features were grouped by classification and clipped to the review window, west −84.493, south 33.704, east −84.465, north 33.731. Field delineation is needed to confirm wetland limits. The extract contains 6 features. [USFWS National Wetlands Inventory](https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0), accessed 2026-12-03.

In the local PostGIS-backed app, enable **Mapped wetlands and riverine habitat** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                       | Android 16, API 36                                            |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| [Screenshot](../../images/field-gis/ios-nwi-wetlands.jpg) | [Screenshot](../../images/field-gis/android-nwi-wetlands.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
