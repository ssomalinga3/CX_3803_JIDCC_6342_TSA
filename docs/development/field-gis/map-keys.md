# Field overlay keys

Map details builds each key from the same visible 2D GIS snapshot as the
MapLibre source. It uses the published feature color and polygon opacity and
shares the renderer's line width, dash pattern, and circle dimensions and stroke.
Each rendered symbol appears once in its layer group. Cached vectors supply
the same inputs. The 3D terrain view keeps its elevation and rendered trail
information. The 2D overlays and keys return with the previous layer selection.

| Layer                                                      | Labels and styles                                                                                                                                                                                                                         |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tree canopy change](atlanta-canopy-change.md)             | City/Georgia Tech change between 2018 and 2023. Green gain and rust loss each start at 0.5 percentage points. Gray is under 0.5 points in either direction. The published color is assigned before the cell's numerical label is rounded. |
| [Mapped flood zones](fema-flood-zones.md)                  | The Atlanta FEMA reference extract identifies the floodway and the 1% and 0.2% annual-chance areas. The three keys use the colors and opacity of their polygons.                                                                          |
| [Mapped wetlands and riverine habitat](nwi-wetlands.md)    | USFWS National Wetlands Inventory labels distinguish the freshwater wetland/pond fill from the riverine fill. Each fill covers multiple inventory classes. Tap the area for its classification.                                           |
| [Atlanta streams](atlanta-streams.md)                      | The City hydrography extract identifies perennial and intermittent streams. Both use solid lines and each has its own color.                                                                                                              |
| [Soil survey map units](ssurgo-soils.md)                   | USDA SSURGO areas use seven colors. Multiple soil units share colors. The palette has one label and the feature sheet gives the unit and code.                                                                                            |
| [Utoy Creek water-quality stations](utoy-water-quality.md) | EPA Water Quality Portal locations use a single circular marker for sites with historical records. The feature sheet gives the station name and ID.                                                                                       |
| [Battle of Utoy Creek](utoy-battlefield.md)                | The National Park Service core area uses a tinted polygon. The study area uses a dashed outline.                                                                                                                                          |

The styles come from the checked-in [field extracts](../../../data/field-gis/)
via the public API or saved GIS snapshot. The current keys cover the seven
overlays above. Other optional field overlays retain their layer names in the
panel. Researcher enables Soil survey map units when present in the catalog.

## Verification on December 7, 2026

Tested the combined panel and GIS changes with the installed Cascade
development clients (1.0.0, build/version code 1) on feature Metro and the
same local PostGIS API. The changes use the existing native modules and
app configuration.

| Platform                                 | Screenshots                                                                                                                                                                                                                           | Observed                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cascade iOS 26, iOS 26.3                 | [Six overlays](../../images/field-gis/map-keys/ios-map-keys.png), [area, stream and station](../../images/field-gis/map-keys/ios-contrasting-overlays.png), [larger Dynamic Type](../../images/field-gis/map-keys/ios-large-text.png) | Expand and Collapse reopened at the same height. Native accessibility exposed layer headings and labels. Scrolling brought the canopy key into view, and a live text-size change reflowed its labels. 3D showed the rendered trail key and 2D restored the field keys. After a cold start during a local API outage, the saved canopy geometry and key appeared together. Retry restored live GIS and kept the selection. |
| Cascade_API_36_Perf, Android 16 / API 36 | [Six overlays](../../images/field-gis/map-keys/android-map-keys.png), [lower keys](../../images/field-gis/map-keys/android-lower-keys.png), [150% text size](../../images/field-gis/map-keys/android-large-text.png)                  | The header bounds stayed fixed after an upward swipe. The body scrolled to the last key. A canopy area, perennial stream line and water-quality station opened the corresponding source records. After a local API outage, a cold start loaded the saved canopy geometry and key. Retry restored live GIS in a separate cold-start check. 3D showed the rendered trail key and 2D restored the field keys.                |

With Follow my location enabled and the local GPS demo in iOS + Android mode,
both maps responded to the approximately 27 m synthetic walk and showed the
off-trail status. Location follow, simulator text sizes and the local API were
restored after testing. Both devices and the shared services remained running.

Automated checks passed for mobile lint and type checking, 360 mobile Jest
tests in 44 suites, formatting, and `git diff --check`. The iOS and Android
JavaScript exports passed separately via `pnpm bundle:check`. Tests cover
shared symbols, source paint parity, multiple enabled overlays, all layers
off, the cache fallback, 3D-to-2D restoration, and the panel cap during drag
and fling.

Native gaps include iOS coordinate taps on map features and the upward header
swipe because coordinate input was unavailable. Full VoiceOver and TalkBack
navigation, device-network-disabled restart, physical devices, and a fresh
permission-denial run remain unverified. Reporting and access-control flows
were outside this presentation change.

### Researcher preset follow-up

On iOS 26.3 and Android 16, choosing Researcher on the feature checkout
automatically showed the soil key alongside cell-signal classes. The local
catalog reported 11 enabled layers and 805 features. The cached-snapshot
regression test checks that Visitor and Staff start with soils off and that
reselecting Researcher restores the soil geometry and key after a manual hide.
[Android screenshot](../../images/field-gis/map-keys/android-researcher-soils.png).
