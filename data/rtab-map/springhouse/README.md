# Cascade Springs stone springhouse

## App icon scene

[cascade-springs-springhouse-app-icon.blend](cascade-springs-springhouse-app-icon.blend)
is the presentation scene for the app icon. It opens at frame 528 with the
icon camera active. The approach mirrors the intact side of the survey model.
An 8 cm terrain shell gives the model a floating edge, and the larger key light
softens shadows. The original water-loop project remains the source for model
bakes and the interactive viewer.

## Spring flow loop

Open [cascade-springs-springhouse-water-loop.blend](cascade-springs-springhouse-water-loop.blend)
and press **Space** to play the 44-second loop in **Spring flow**. It opens
from the front right, looking down over the stairs toward the façade. Drag
with the middle mouse button to orbit while it plays. The scene camera stays fixed,
and the viewport is free to move. The animated water meshes and their shape
keys are in **Spring water · animated**. The **Inside the spring chamber**
camera is available for inspecting the collection basin.

Water rises in the enclosed basin and exits through the small circular opening.
The stream arcs clear of the façade and lands about 34 cm from the outlet on
the dry floor of the catch box. As the box fills, the jet and splash follow the
rising surface. Water is first visible in the box at 4.5 seconds and spreads
into the forecourt at 11.8 seconds. The wet front travels at about 0.17 m/s on
flat ground, accelerates downhill, and pauses at higher ground until the
waterline clears it. Water reaches the lower landing at about 17.4 seconds and
the first tread above it at about 24.5 seconds. The visible section of the
pool covers about 10.6 m² at its widest, including 0.96 m² on that tread.
Its deepest point is about 38 cm. As the water recedes, the higher ground
dries first.

The supplied site photos inform the narrow catch box, stair run, and rear
retaining wall. The right-hand triangular cut follows the squared-off end of
the original right wall through the stairs to the upper landing. The exposed
faces show layered soil, stair aggregate, and the masonry core. The rear
fieldstone and coping form a continuous run between both surveyed side-wall
ends. The coping continues across the stair opening to form the top tread.
The surrounding grade meets the outside masonry beneath the coping,
and the forecourt meets the base of the stairs just below the lowest tread.
The box depth, concealed outlet route, and fill timing are illustrative.

Use **frame 769** (32 seconds) for the full-pool poster while the outlet is
running. The poster camera is **Springhouse · three-quarter preview**, with
a 1.25 aspect ratio and transparent background. The revised forecourt,
stairs, and retaining walls require a new static bake. Regenerate the water
morphs alongside it so the water depth uses the updated ground.
The pool uses one vertical-only pose per second, matching the mobile morph
sampling. The diagonal cut also shows a vertical section of the water. The
surface reaches beneath the eaves and closes against the foundation and
retaining walls. Level surface normals keep the dry mesh's slopes from
appearing as triangular reflections in the mobile export.
Blender fades the pool by depth so the dry mesh leaves the stone visible.
The Blender text block **Spring flow timing** lists the front arrival times
by region and the visible wet area every second.

- [1913 Georgia Geological Survey, Bulletin 20, p. 48](https://epd.georgia.gov/document/publication/b-20-preliminary-report-mineral-springs-georgia-1913/download) records a flow of about five gallons per minute at Spring No. 2.
- [The Cascade Springs history](https://www.cascadehistory.com/cascade-springs-atlanta/) describes the concrete basin and valve system used for bottling.
- [National Register springhouse documentation](https://npgallery.nps.gov/GetAsset/b7b9c42d-c068-4eac-ac63-ce7f6ede683d) and [regional oral histories](https://sgcld.thelibrary.org/lochist/periodicals/bittersweet/su77j.htm) document low outlets, channelled water, and washing at other springhouses.

## Recovered side textures

Open [cascade-springs-springhouse-recovered-sides.blend](cascade-springs-springhouse-recovered-sides.blend)
for the current model. **Façade close-up** shows both sides and the front corners,
and **Springhouse preview** shows the [full site render](cascade-springs-springhouse-recovered-sides.png).

The front uses its original dedicated 3072 × 4096 registered RGB texture with
a material adjustment that softens the brightest mortar tones.
Each flank uses its own packed 1000 × 1350 atlas, reprojected from calibrated
RTAB-Map photos with scan-depth and visibility checks. Samples from the same
wall photos fill the lower-confidence areas, especially toward the rear. The
inferred rear gable uses a mineral finish based on the sampled colors.
**Photo alignment** retains the original 20 camera guides.

## Wrapped front masonry

Open [cascade-springs-springhouse-wrapped-masonry.blend](cascade-springs-springhouse-wrapped-masonry.blend)
for the previous wrapped-material study. **Façade close-up** shows both rounded front corners
side by side. **Springhouse preview** shows the [full site render](cascade-springs-springhouse-wrapped-masonry.png),
and **Modeling** opens the editable model.

The front and both side walls share a procedural fieldstone material. Its
coordinates follow the measured corner radii so stone courses and mortar
continue around the building. The 20 original camera guides are in
**Photo alignment**. The packed **Façade · registered RGB 3072 × 4096**
image remains available in the Image Editor as a reference.

## Continuous material finish

Open [cascade-springs-springhouse-continuous-materials.blend](cascade-springs-springhouse-continuous-materials.blend)
for the earlier material pass. **Springhouse preview** shows the full site,
and **Façade close-up** shows the curved eaves and stonework. Choose
**Modeling** to orbit the editable reconstruction. The
[overview render](cascade-springs-springhouse-continuous-materials.png) is also
available separately.

The front retains its packed 3072 × 4096 texture from calibrated source photos.
The side and rear masonry, retaining walls, coping, roof, steps, dressings,
boardwalk, and terrain use continuous procedural materials. The retaining-wall
masonry follows the arc length of each curved wall so the stone and mortar
stay at a consistent scale through the bends. The model retains the measured
geometry and 20 packed photo guides from the previous revision.

## Custom rebuild

Open [cascade-springs-springhouse-edge-fit.blend](cascade-springs-springhouse-edge-fit.blend)
for the geometry and photo alignment pass. The [render](cascade-springs-springhouse-edge-fit.png)
shows the entrance, treads, and retaining wall from the presentation camera.
The **Hand-built springhouse** collection contains separate editable objects
for the stone building, arch surrounds, roof, coping, treads, boardwalk, and
drainage. It uses newly authored, closed mesh volumes with bevels on exposed
edges.

This revision uses the original RGB photos overlaid on the model in Blender
at their optimized camera poses. The corrected entrance is about 0.59 m
wide and 1.05 m high, and the back of the upper inset sits roughly 10 cm
farther forward than it did in the first rebuild. The 2.41 m ridge cap
follows the measured roof run, and the ogee profile uses smooth curves
through the photographed roof outline. The façade now rolls into both side
walls along corner sections from the database, with roughly 4–8 cm roundovers.
Each front eave has its own measured projection and rounded return. The sill
and projecting stone base courses have eased exposed corners.

The stair flight is one closed mesh with an upper landing, five treads,
and a lower landing. Named vertex groups select individual levels. The
rounded nosings and both edges of the left retaining-wall coping were
shaped from the source views, with step heights checked against the
optimized mesh.

### Compare against the photos in Blender

The custom file opens in **Photo alignment** at frame 153. Move the
playhead to any named marker to see that original image over the edited
geometry. Choose **Cascade Springs | Custom springhouse** from the scene
picker to view the full model.
Adjust its viewport opacity under **Camera Data → Background Images**.
Press F12 to render the same photo and geometry together. **Model opacity**
under the scene's custom properties controls the geometry in the rendered
overlay.

| Frame    | What to check                                        |
| -------- | ---------------------------------------------------- |
| 010      | Both edges of the curved approach coping             |
| 017, 022 | Rounded stair nosings, risers, and the wall junction |
| 089      | Ogee profile, ridge, and upper inset                 |
| 121      | Main arch, sill, and depth of the opening            |
| 059, 153 | Left masonry corner and curved eave return           |
| 093, 141 | Right masonry corner and curved eave return          |

Each of the 20 photos is packed into the file. The **RTAB-Map original**
collection contains the hidden mesh reference. The rear gable, roof thickness,
ground below the stairs, and presentation terrain edge are estimates where
the capture has limited coverage.

## High-resolution façade option

The [façade-detail Blender file](cascade-springs-springhouse-facade-detail.blend)
opens at camera 06 for close inspection. See the
[full-size façade render](cascade-springs-springhouse-facade-detail.png).
The front masonry uses a dedicated packed 3072 × 4096 texture and a separate
UV layer. The bake reprojects close, calibrated 720 × 960 RGB frames from the
database, with the shared atlas supplying color where the source views are
weak. The texture resolution gives the combined views room to retain finer
detail. The captured images set the limit on how much detail can be recovered.

## Scan study

Open [cascade-springs-springhouse.blend](cascade-springs-springhouse.blend) in
Blender 5.3. The default viewport and [render](cascade-springs-springhouse.png)
show the entrance, curved stair flight, and retaining wall together. Use
Numpad 0 for the active camera. The scene also has cameras for the façade,
the arch, and the stair treads. The matte ground belongs to the presentation
collection.

The continuous survey mesh has vertex groups for editing the building, stairs,
wall, ground, and spring chamber. The two fitted roof slopes, ridge cap, and
rear roof edge are separate objects. Both photo atlases are packed. The original
optimized mesh is in the disabled **RTAB-Map original** collection. Enable it
and hide **Springhouse and stone approach** to compare the capture in place.

## Source and photo alignment

[J6-79](https://gatech-team-f1s41wh9.atlassian.net/browse/J6-79) uses
[`260924-151514.db`](../260924-151514.db). The database holds 154 RGB-D frames,
147 optimized camera poses, and 127,953 optimized mesh triangles. The model
keeps the local metric scale and subtracts `(2.20, −2.03, −2.585)` m from the
RTAB-Map coordinates to center the scene and set the lowest captured ground
near zero. The 4K masonry atlas uses visibility and depth checks when
projecting the original RGB frames, with scan colors where photo coverage
is weak.

In the **Photo alignment** scene, choose a named timeline marker and enter
Camera View. Each of the 20 marked cameras uses the optimized pose and RGB lens
calibration for its packed source photo. In Camera Data → Background Images,
adjust the opacity to compare the mesh and photo. Useful starting frames are
17 for stair treads and risers, 25 and 35 for the retaining wall toe, 89 for the
façade and upper inset, 121 for the open arch, and 141 and 153 for the two roof
slopes.

## Reconstruction and repairs

- Kept the captured façade, chamber walls, stair treads, retaining walls, and
  adjacent ground in their surveyed proportions. Smoothed surface noise by at
  most 6 mm with the original exposed boundary vertices held in place.
  Removed 1,753 source triangles in detached fragments, degenerate faces, and
  roof fragments replaced by the fitted surfaces.
- Fitted the weathered roof slopes, fascia, ridge cap, and eave termination
  against the overlapping outlines and ridge endpoints in frames 83, 85, 89,
  93, 138, 141, 148, 149, and 153. The 2K roof atlas uses projected photo color
  and sampled aggregate where the photos only see the slope at a grazing
  angle. Roof thickness and texture on the far edge are estimated from the
  visible profile.
- Added 641 repair triangles across 18 gaps. Boundary geometry anchors each
  patch. Registered depth from frame 25 also constrains the two larger patches
  at the wall toe. The main arch remains open into the captured chamber. The
  upper inset, drainage details, and unobserved exterior boundaries remain
  visible.

The `scan_repair_id` face attribute identifies each patch. Centers below are in
the original RTAB-Map coordinate system, in meters.

| ID     | Center (x, y, z)     | Triangles |
| ------ | -------------------- | --------: |
| 48685  | (3.27, −0.90, −1.88) |        52 |
| 10809  | (4.07, −4.32, −0.83) |        32 |
| 44342  | (2.51, −1.75, −2.39) |        30 |
| 43047  | (1.73, 0.47, −1.38)  |        19 |
| 5800   | (3.71, −4.16, −2.01) |        21 |
| 28486  | (4.69, −2.83, −1.48) |        17 |
| 65590  | (4.79, −2.84, −0.74) |        11 |
| 46876  | (2.73, −1.04, −2.40) |        13 |
| 46673  | (3.25, −1.25, −1.94) |         6 |
| 4109   | (2.74, −4.38, −2.23) |         7 |
| 7693   | (3.78, −4.82, −1.74) |         6 |
| 44605  | (3.03, −1.99, −2.46) |         6 |
| 31822  | (1.04, −1.19, −1.90) |         6 |
| 9669   | (4.03, −4.31, −1.63) |         6 |
| 43031  | (1.41, 0.51, −1.41)  |         4 |
| 29610  | (4.76, −2.83, −0.95) |         4 |
| 446151 | (3.30, −1.47, −2.15) |       303 |
| 446152 | (3.19, −1.86, −2.36) |        98 |

The rear exterior, underground spring structure, and terrain outside the capture
have limited coverage. The surrounding ground and foliage end at the survey
boundary. Mobile export and viewer integration are follow-up work in J6-79.
