# Cascade Springs boilerhouse

Open `cascade-springs-boiler.blend` in Blender 5.3. It opens in a perspective
viewport centered on the boilerhouse. Drag with the middle mouse button to
orbit, scroll to zoom, and hold Shift while middle-dragging to pan. Numpad 0
switches to the presentation camera used for `cascade-springs-boiler.png`.
The firebox and broadside cameras provide closer views of the fittings and
casing.

The `Boiler` collection contains the casing, brick foundation, firebox doors,
tube sheet, fittings, and nearby equipment. The `Boilerhouse cutaway` collection
can be hidden to work on the boiler by itself. Enable `RTAB-Map evidence` to
compare the model with the aligned scan. The photos and paint textures are
packed into the Blender file.

## Photo guides

Switch scenes to `Photo alignment` and set the current frame to a numbered
timeline marker. Each camera uses the RTAB-Map pose and lens calibration for
its photo. Start with frame 98 for the crown, 101 for the torn flue, 149 for
the projecting upper housing, 153 for the firebox, or 154 for the equipment cover.
Press Numpad 0 to enter Camera View if needed. Adjust the image opacity under **Camera Data → Background
Images** to compare the photo and mesh. The guide scene and the presentation
scene share the same boiler geometry. `Site photo guides` shows three
additional site photos without camera calibration.

The guide review refined the casing crown, traced the torn flue opening,
repositioned the visible pipes, refined the firebox openings, and lowered the
equipment cover to match the photographed assembly.

The casing crown is about 2.93 m above the model floor at the rear and
2.82 m at the front. Lowering it by 7.5 cm brought the silhouette closer
to the aligned photos in frames 98 and 99. The handwheel connects to the
upright riser through a valve body and stem. The partly hidden valve casting
is inferred from frame 98 and the site broadside.

## Front assembly

Use `Firebox • inspection` for the rebuilt front or `Smokebox · rim inspection`
for a close view of the upper housing and its door. The coiled drop handle,
five-slot casting, center damper pin, and inner liner move with the near
firebox door. Grate bars sit behind the two lower openings on shared supports.
The upper housing projects from the boiler as a fixed assembly. A single
cleanout door mounts on its forward face and is saved open for inspection.
The housing projects straight from the boiler casing. Its rounded,
squared-off cross-section runs at a constant size and meets the flat front
at a distinct edge. The near-side paint marks come from frame 149, over
aged enamel. The flat cast door turns around a pin outside the edge of
the leaf.
The rim, chamber lining, and longitudinal tube bores form one connected
mesh that runs through the projection.
The projection and closed door are centered on the boiler casing after the
shift toward the shed back wall. The front opening and throat follow that
position into the tube bank.

In the `Firebox and cleanouts` collection, each door's `· pivot` object marks
its hinge axis. Set its local Z rotation to zero to check the closed position.
The upper cleanout door is open 50° in the saved pose (local Z −50°).
Frames 150, 152, and 153 show the latch and grille. Frame 154 shows the shifted
equipment lid and exposed cross ribs. The exact spring dimensions are estimated
from the photographs.

The brick foundation has recessed lime mortar between bricks and courses.
The raised **KEWANEE / TYPE C** lettering on the forward cleanout door follows
markings on other Type C boilers. The placement on this door is inferred
because the Cascade Springs photos reviewed so far do not show a legible
mark. [Ellet High School boiler photos](https://personal.garrettfuller.org/kewanee/kpics/michaell.html)

| Evidence                                                                                                                                                                           | What it informs                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `260924-150940.db`, especially frames 96–132 and 150–160                                                                                                                           | Casing length of about 2.7 m, rear crown, brick plinth, near-side paint, flue damage, and visible fittings and adjacent equipment |
| Supplied broadside close-up and calibrated frames 149–151                                                                                                                          | Fixed upper housing, its painted side and lower edge, and a door on the housing's forward face                                    |
| [2022 Cascade Springs photographs](https://packgoats.wordpress.com/2022/05/22/georgia-the-battle-of-utoy-creek-at-cascade-springs-nature-preserve/)                                | Full broadside, two arched firebox openings, and the recessed tube-sheet pattern                                                  |
| [Daniel F.'s 2020 site record](https://garrettfuller.org/personal/kewanee/kpics/danf.html) and [Kewanee's 1933 Type C catalog](https://archive.org/details/kewaneetypecelec00kewa) | Identification and historical references for the casing and fittings. The exact Type C variant is unverified.                     |

The far wall of the upper housing, the full door dimensions and hardware,
hidden tube depths and rear return, and portions of the pipe routes are
estimated. The missing shed roof and slab perimeter are presentation choices
that expose the boiler and show where it sits in the shed.
