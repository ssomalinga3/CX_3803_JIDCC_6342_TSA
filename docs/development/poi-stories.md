# Point-of-interest stories

Tapping certain landmarks now opens a short, illustrated story in the existing
feature sheet. The story is written from the Cascade Springs Nature
Conservancy's public website, so visitors can understand the place without
leaving the app. Text and photos are bundled with the app and work offline.
Each story ends with a tappable **Read more on the Cascade Springs Nature
Conservancy website** link to the most relevant original page. Requested by the
project owner on December 3, 2026; see [decisions](../decisions.md).

## What a visitor sees

1. The 3D model, where one exists (unchanged; see
   [Boilerhouse 3D model](boilerhouse-model.md)).
2. The title, then one or two plain-language paragraphs on what is in front of
   them and why it matters, followed by a photo with caption and credit.
3. Short optional sections where the sources support them: **What to look
   for**, **History**, **Visiting now**, **Restoration**, **Plans for the
   ruins** and **Where it is**. The last one shows part of the Conservancy's
   2020 trail map and explains what it shows.
4. **Map details**: the source map attributes and attribution, as before. When
   the story title differs from the source label, the original label appears as
   **Source label**. A source description is kept as inert text under **Source
   description**.
5. **Optional external resources**, where a full report adds something, each
   with a note saying why it is worth opening and how large it is.
6. The **Read more** link, always last. Its note says the content above is
   saved in the app.

Links open in the in-app browser (`expo-web-browser`), or the system browser if
that fails, and only after a tap. Nothing is fetched to show the sheet. Images
are local Metro assets rendered with `expo-image`. GIS source HTML stays inert
text as before: My Maps photos, links and markup are never loaded or activated.
Points without a story keep the original sheet unchanged.

Content lives in [`mobile/src/data/feature-stories.ts`](../../mobile/src/data/feature-stories.ts),
keyed by the stable source feature ID (the same suffix match as
`feature-models.ts`). Image metadata lives in
[`mobile/src/data/poi-media.json`](../../mobile/src/data/poi-media.json).
On the map, a point whose story has a photo and no 3D model shows a round
photo badge, a thumbnail of its lead photo, in place of the plain dot (the
Springhouse and Boilerhouse keep their 3D-model badges). Badges live in
`mobile/assets/poi-markers/`, are made with `tools/model-orbit/make_marker.py`
from the bundled photo, and are wired in `mobile/src/data/map-markers.ts`; a
test fails if a photo story lacks one:

```sh
uv run --locked --project tools/gis python tools/model-orbit/make_marker.py \
  mobile/assets/poi/cascade-falls.webp mobile/assets/poi-markers/cascade-falls-marker 0.62 0.5 0.5
uv run --locked --project tools/gis python tools/model-orbit/make_marker.py \
  mobile/assets/poi/frog-pond.webp mobile/assets/poi-markers/frog-pond-marker 0.34 0.51 0.55
```

On the map, a storied landmark is labelled with its story title, so the
marker reads “Springhouse” rather than “Spring (My Maps annotation)”
(`storyLabelField` in `feature-stories.ts`, a MapLibre `match` on feature ID
that falls back to the source name). Existing landmarks retain their geometry,
source labels, attribution and 3D models. The Battle of Utoy Creek is imported as a separate public landmark
layer alongside the supplied map. Its full positioning note appears under
Map details. See the [interpretive point record](../../data/cascade-springs-gis/INTERPRETIVE-POINTS.md).
When the [battlefield layer](field-gis/utoy-battlefield.md) is available,
**View battlefield** in the battle story enables it and frames both NPS boundaries.

## Points changed

| Source feature ID                        | Source label                     | Map and sheet title              | Read more (original public page)                                                               |
| ---------------------------------------- | -------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `cascade-map-a5fbda05ca7ec64e`           | Spring (My Maps annotation)      | Springhouse                      | [The Springhouse Boardwalk](https://cascadespringsnature.org/the-springhouse-boardwalk/)       |
| `csnp-pdf-poi-boilerhouse`               | Boilerhouse and Greenhouse Ruins | Boilerhouse and Greenhouse Ruins | [About](https://cascadespringsnature.org/about/) (hosts the history section)                   |
| `csnp-pdf-poi-waterfall`                 | Waterfall                        | Cascade Falls                    | [The Cascade Ravine Walk](https://cascadespringsnature.org/cascade-ravine-walk-3/)             |
| `csnp-pdf-poi-wildlife-frog-pond`        | Frog Pond / Spring               | Frog Pond / Spring               | [Frog Pond Spring Restoration](https://cascadespringsnature.org/frog-pond-spring-restoration/) |
| `csnc-interpretive-battle-of-utoy-creek` | Battle of Utoy Creek             | Battle of Utoy Creek             | [About](https://cascadespringsnature.org/about/)                                               |

The Springhouse and Boilerhouse sheets list one optional external resource:
Russell A. Zaring, “Cascade Springs: An Atlanta Urban Spa,” _Atlanta History_,
Fall 1987, reposted as a [Conservancy flipbook](https://cascadespringsnature.org/3d-flip-book/cascade-springs-an-atlanta-urban-spa-by-russel-a-zaring/)
([PDF](https://cascadespringsnature.org/wp-content/uploads/2024/05/cascade-springs.pdf), 15 pages, about 21 MB).

The springhouse story describes the 1910 Spring No. 2 springhouse. Its
curved gable and arched opening match the Conservancy's photo, the 1910
photograph in the 1987 article and the existing 3D model. The second, smaller
springhouse near the waterfall (the “First Spring”, restored from 2021) is
mentioned in the Cascade Falls story rather than given its own marker.

## Sources

The source was a local archive of `cascadespringsnature.org` captured on
December 2, 2026. Its `pages.tsv` and `manifest.tsv` trace each file to its
public URL, and `inventories/media.json` provides the WordPress media records.
The archive stays outside the repository; only the optimized images, their
original URLs and SHA-256 hashes are committed.

| Source (original public URL)                                                                                                                                  | Used for                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Home page](https://cascadespringsnature.org/)                                                                                                                | Preserve overview: waterfall, three artesian springs, human impacts including greenhouses; 1979 purchase; 2019 boardwalk; 2022 Frog Pond restoration partners |
| [About](https://cascadespringsnature.org/about/)                                                                                                              | Founding committee and 1979 purchase; history section embedding the 1987 article                                                                              |
| [The Springhouse Boardwalk](https://cascadespringsnature.org/the-springhouse-boardwalk/)                                                                      | 2019, $20,000, 200 ft ADA-compliant boardwalk near the main springhouse                                                                                       |
| [The AKA – WAWA – CSNC Collaboration](https://cascadespringsnature.org/the-aka-wawa-csnc-2/)                                                                  | Three springs (two springhouses and the frog pond); collapsed springhouse by the waterfall, restoration from 2021                                             |
| [The Cascade Ravine Walk](https://cascadespringsnature.org/cascade-ravine-walk-3/) (July 3, 2026)                                                             | Ravine, waterfall and First Spring; erosion; stone crossing; construction from July 6, 2026; Indigenous homelands; resort and water analyses                  |
| [Cascade Falls Access Improvement](https://cascadespringsnature.org/cascade-falls-access-improvement/)                                                        | 250+ daily visitors (spring 2023); the falls' role in the community's name and identity                                                                       |
| [Frog Pond Spring Restoration](https://cascadespringsnature.org/frog-pond-spring-restoration/)                                                                | Why frogs matter as indicator species                                                                                                                         |
| [1987 _Atlanta History_ article (PDF)](https://cascadespringsnature.org/wp-content/uploads/2024/05/cascade-springs.pdf)                                       | Springhouse (1910), bottling, 1913 survey, resort (1917), greenhouses (1909–1972), Sandtown Trail, Battle of Utoy Creek, 1979 purchase                        |
| [Envisioning Cascade Nature Preserve, Feb. 2018, V4 (PDF)](https://cascadespringsnature.org/wp-content/uploads/2022/01/Cascade-Nature-Preserve-Design-V4.pdf) | Proposed reuse of the greenhouse ruins; community comments                                                                                                    |
| [CSNC Wayfinding Concepts, 2024 (PDF)](https://cascadespringsnature.org/wp-content/uploads/2024/03/CSNC-Wayfinding-Concepts.pdf)                              | Proposed interpretive sign topic: commercial greenhouse ruins in the Art Meadow                                                                               |
| [Trail map, January 15, 2020 (PDF)](https://cascadespringsnature.org/wp-content/uploads/2022/01/Map-1-22-2020.pdf)                                            | Relative positions of Spring House, Cascade Falls and Frog Pond natural Spring                                                                                |

The Kewanee identification of the boiler comes from this repository's
[boilerhouse model record](boilerhouse-model.md), not from the website.

## Media

Six images come from the Conservancy website and two are public-domain
historical maps. All eight are bundled as metadata-free WebP (about 1.1 MB
total). The Conservancy photos name their source pages and record the lack of
photographer credits. The two battle maps retain their original attribution.

| App image                    | Original                                                                                                                       | Page                                                    | Crop              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----------------- |
| `springhouse-facade`         | [david-3-1631582202.jpg](https://cascadespringsnature.org/wp-content/uploads/2021/09/david-3-1631582202.jpg)                   | About                                                   | bottom 6%         |
| `boilerhouse-shed`           | [IMG_3206-scaled.jpeg](https://cascadespringsnature.org/wp-content/uploads/2023/08/IMG_3206-scaled.jpeg)                       | Explore                                                 | top 6%            |
| `cascade-falls`              | [waterfall.jpg](https://cascadespringsnature.org/wp-content/uploads/2021/10/waterfall.jpg)                                     | media library; marked “Cascade Springs Nature Preserve” | none              |
| `ravine-before`              | [Ravine-before-image-scaled.jpeg](https://cascadespringsnature.org/wp-content/uploads/2026/07/Ravine-before-image-scaled.jpeg) | The Cascade Ravine Walk (captioned there)               | top 10%           |
| `frog-pond`                  | [IMG_9459-scaled.jpg](https://cascadespringsnature.org/wp-content/uploads/2024/02/IMG_9459-scaled.jpg)                         | Home page, Frog Pond Spring Restoration card            | top 20%           |
| `trail-map-2020-springs`     | [Map-1-22-2020.pdf](https://cascadespringsnature.org/wp-content/uploads/2022/01/Map-1-22-2020.pdf)                             | page 1, rendered at 4,800 px                            | northeast section |
| `utoy-creek-battlefield-map` | [NPS battlefield map](https://commons.wikimedia.org/wiki/File:Utoy_Creek_Battlefield_Georgia.jpg)                              | American Battlefield Protection Program, 2010           | none              |
| `utoy-creek-1864-map`        | [Detail of siege map](https://commons.wikimedia.org/wiki/File:Battle_of_Utoy_Creek_area.jpg)                                   | O. M. Poe and E. Molitor, U.S. Engineer Bureau, 1864    | source detail     |

Deliberately not used:

- **“Historic water analysis documents”** (`2026/07/54F4AB44-…jpg`). The image
  is labelled as a modern rendering, not an original document. Its 1913 details
  also conflict with the 1987 article: the article names S. W. McCallie as state
  geologist and dates Gresham's company to 1917.
- **Photographs printed in the 1987 article** (1910 springhouse, 1925
  bungalows, 1940s nursery). The article credits them to the author. The sheets
  describe them in text and link the article instead.
- **AI conceptual renderings** on the Ravine Walk and Nature Center pages. The
  site itself says they are not exact representations.
- **The `2023/06/cascade-springs-nature-preserve-01-763x509-1.jpg` waterfall
  photo.** Its file name suggests it was copied from another site.
- **Boardwalk photos.** They are 400 px or smaller, too small for a full-width
  image.
- **Photos showing identifiable people.**

## Unresolved gaps for review

- **Image reuse and credits.** Resolved December 3, 2026: the project team
  works for the Conservancy, so its website text and images are the client's
  own material. Keep the credits as written.
- **Battle of Utoy Creek.** Confirm the best visitor-facing position and wording
  with the Conservancy or a local historian. The current pin is roughly 20 m
  from Battle Ridge Trail and represents the general area.
- **Boilerhouse photo match.** The website does not caption `IMG_3206`. It is
  matched visually to the RTAB-Map boilerhouse (board walls over
  concrete-block corners, metal flue, graffiti) and to its location near the
  trailhead. Confirm with the Conservancy.
- **Pump House versus Boilerhouse.** The Conservancy's 2020 map labels a
  “Pump House” in about the same place as the supplied PDF's boilerhouse
  symbol. Whether they are the same structure is unknown, so the sheet does not
  mention the pump house.
- **Boiler dates.** The sources do not say when the boiler was installed or
  which greenhouses it heated, and the sheet says so.
- **Spring identity.** The existing [landmark reconciliation](../../data/cascade-springs-gis/PDF-MAP.md#landmark-reconciliation)
  leaves the two spring markers unreconciled. The stories follow the
  Conservancy's description: three springs, two with springhouses, plus the
  frog pond. They do not move or merge markers.
- **Time-sensitive text.** Cascade Falls says Ravine Walk construction began on
  July 6, 2026 (per the Conservancy's July 3 update). The archive has no later
  status. Update the text when the project is complete.
- **Points left unchanged.** Quarry, Old Building, Bailey Art Plaza, Outdoor
  classrooms (west/east), Bridge, Picnic area, Specimen tree, Rock outcrops,
  Parking lot and the My Maps route annotations. The archive has no reliable
  description or matched photo for them. Leads for later review:
  - [Radcliffe Bailey](https://cascadespringsnature.org/radcliffe-bailey/)
    has construction photos but no text.
  - The [Chase Blackwell](https://cascadespringsnature.org/the-chase-blackwell/)
    and [Aaron Richardson](https://cascadespringsnature.org/the-aaron-richardson-2/)
    Eagle Scout pages have photos only.
  - The home page mentions 250-million-year-old rocks without placing them.
- **Figma.** The [History Detail](https://www.figma.com/design/zotPKNdYIDv72Bc1mc57CQ/mid-fidelity-prototype?node-id=52-188)
  frame requires sign-in and was not reviewed. The sheet reuses the existing
  card styling; owner review of the layout remains open.

## Regenerate the images

Use the locked GIS environment (Pillow and PyMuPDF) with a local copy of the
website archive. The script checks each source's SHA-256, then applies the
recorded crop and size and rewrites the WebP files and their dimensions.

```sh
uv run --locked --project tools/gis python tools/poi-media/prepare_media.py \
  --archive ~/Downloads/cascadespringsnature.org-archive-2026-12-02
# Without the archive: confirm every bundled image exists at its recorded size.
uv run --locked --project tools/gis python tools/poi-media/prepare_media.py --check
```

To add an image, add an entry to `poi-media.json` and a static `require` in
`feature-stories.ts`. `feature-stories.test.ts` fails if an image is unused,
missing, uncredited or without alt text and caption.

## Verification record

December 3, 2026. Both simulators used the Points checkout through Metro and
a loopback Wrangler Worker backed by an isolated PostGIS database. The public
GIS API returned the Battle of Utoy Creek point and the complete positioning
note. The Visitor map showed the five custom badges and no synthetic demo GIS.

| Device                              | Map markers                                  | Story and historical map                                | Full positioning caveat                                             |
| ----------------------------------- | -------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------- |
| iPhone 17 simulator, iOS 26.3       | [Map](../images/poi-stories/ios-map.jpg)     | [Story](../images/poi-stories/ios-battle-story.jpg)     | [Positioning](../images/poi-stories/ios-battle-positioning.jpg)     |
| Cascade API 36 emulator, Android 16 | [Map](../images/poi-stories/android-map.jpg) | [Story](../images/poi-stories/android-battle-story.jpg) | [Positioning](../images/poi-stories/android-battle-positioning.jpg) |

Android opened the story by tapping its map badge. On iOS, a temporary local
test hook passed the point through the app's hit-selection function, opened the
real feature sheet and scrolled to the caveat. The hook was removed after
capture. A physical map tap on iOS remains to be checked. The existing iOS
development client was reused because the separate icon rebuild failed in Expo
native compilation.

Workspace lint, type checks, unit tests and both JavaScript exports passed.
The exports include all eight story images and the three photo badges at
each scale. A fully offline cold restart with an embedded bundle and a
physical-device test remain unverified.
