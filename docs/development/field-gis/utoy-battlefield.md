# Battle of Utoy Creek overlay

In **Choose GIS Layers**, switch on **Battle of Utoy Creek** to see the shaded
area of main fighting and the dashed outline of the wider battlefield study
area beneath today's trails. The layer starts off in each preset. In the Battle
of Utoy Creek story, **View battlefield** turns the layer on, closes the sheet
and fits both boundaries without requesting GPS. Both NPS polygons contain the
preserve, so the button frames the whole battlefield. The chooser switch keeps
the current view. Tap an area for its description and source.

The boundaries are historical interpretations. Public access follows the
marked preserve trails and posted access rules. The 1864 Poe and Molitor map
remains an offline illustration in the story.

## Import and provenance

```sh
pnpm --dir backend db:import:field utoy-battlefield
```

Run against the same database as the public GIS API. The command replaces
`cascade-field-utoy-battlefield` atomically. The display data comes from the
[NPS American Battlefield Protection Program dataset](https://irma.nps.gov/DataStore/Reference/Profile/2279739).
The [core area](https://services3.arcgis.com/mTaShYKffyWc5uRb/ArcGIS/rest/services/CW_CoreArea_Regional/FeatureServer/0)
and [study area](https://services3.arcgis.com/mTaShYKffyWc5uRb/ArcGIS/rest/services/CW_StudyArea_Regional/FeatureServer/0)
services each return one feature for `SITE='GA019'`. The December 3, 2026
snapshot preserves the WGS84 vertices and normalizes polygon geometries to
`MultiPolygon`. The two features use stable IDs `ga019-core` and `ga019-study`.

After one successful GIS refresh, the overlay is stored in the same public
snapshot cache as the trails. A cached catalog that predates the import keeps
the story and its bundled map images available. The button appears once the
battlefield data is available. Offline basemap coverage follows the selected
basemap's saved region.

## Verification

On December 3, 2026, the loopback Worker served exactly two Utoy Creek features
from a fresh local PostGIS database after two imports. Workspace verification
and `pnpm backend:check` passed, including both platform JavaScript exports and
the Worker dry run and HTTP checks.

| iPhone 17, iOS 26.3                                                               | Cascade API 36 emulator, Android 16                                                       |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Layer enabled at preserve zoom](../../images/field-gis/ios-utoy-battlefield.jpg) | [Full extent after View battlefield](../../images/field-gis/android-utoy-battlefield.jpg) |

Both simulators used the existing development clients and the loopback Worker.
On iOS, the story opened from the map badge and showed the action. The layer
chooser displayed the two areas without changing the view. On Android, the
story action closed the sheet, enabled both areas and framed the battlefield
with location off. The iOS story-to-map tap and a fully offline device restart
with an embedded bundle remain unverified. Jest covers the story action with a
saved snapshot and the older-cache fallback.
