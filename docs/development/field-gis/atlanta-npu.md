# Neighborhood Planning Units

Shows where the preserve crosses from NPU I into NPU R along the southern edge.

City NPU layer 4. Selected intersecting polygons for the local window and kept their full geometry. The GIS overlap is approximately 90% NPU I and 10% NPU R. The park directory lists NPU I. The extract contains 3 features. [City of Atlanta Department of City Planning](https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer/4), accessed 2026-12-03.

In the local PostGIS-backed app, enable **Neighborhood Planning Units** in **Choose GIS Layers**.
See the [field GIS guide](README.md) for the import step.

| iPhone 17, iOS 26.3                                      | Android 16, API 36                                           |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| [Screenshot](../../images/field-gis/ios-atlanta-npu.jpg) | [Screenshot](../../images/field-gis/android-atlanta-npu.jpg) |

The screenshots show one new overlay at a time with the existing trails and
the USGS Topographic basemap. Both use the installed development clients and
a disposable PostGIS-backed Worker. Screenshot selection used the same app
visibility and camera methods as the map controls.
