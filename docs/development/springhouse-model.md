# Springhouse 3D model in the feature sheet

Tapping the **Spring** annotation (`cascade-map-a5fbda05ca7ec64e`) on the map
opens the feature sheet with an interactive 3D model of the stone springhouse,
its approach steps, retaining walls and the surrounding ground. It uses the same
viewer, interactions and offline behaviour as the
[boilerhouse model](boilerhouse-model.md).

The preserve has two springs. The springhouse stands over the one nearer the
boilerhouse, which is the **Spring** annotation (about 115 m from the
boilerhouse); the PDF map's **Frog Pond / Spring** marks the other (about
144 m away). Both points carry some positioning uncertainty, so the model is
keyed to the feature rather than to coordinates, in `featureModel()` in
`mobile/src/data/feature-models.ts`.

On the map, the Spring annotation shows a round badge with a miniature of the
springhouse instead of the plain dot. Regenerate it after a camera change with:

```bash
python3 tools/model-orbit/make_marker.py mobile/assets/models/springhouse-poster.webp mobile/assets/models/springhouse-marker 0.55 0.70 0.36
```

## Source

`data/rtab-map/springhouse/cascade-springs-springhouse-water-loop.blend`, the
current reconstruction with the 44-second spring flow loop described in that
folder's README. See the [source archive](../../data/rtab-map/README.md) for Git LFS setup. The
poster and opening view use the `Springhouse · three-quarter preview` camera
at a 1.25 aspect; the file's own scene camera is a square close-up of the water.
The `Matte ground • presentation only` plane is left out of the poster and model.

Every light enabled for rendering is baked, as in an F12 render, including the
water collection's own lights. Blender's rendered viewport can look darker
because the three large presentation lights are hidden there. For that moodier
look, bake with
`LIGHTS_OFF="Soft afternoon key,Open sky fill,Soft canopy rim"`.

## App icon

The [icon scene](../../data/rtab-map/springhouse/cascade-springs-springhouse-app-icon.blend)
renders frame 528 of the water animation from a close orthographic camera. It
mirrors the intact side of the approach across the stair centerline and uses
a thin terrain shell. Softer presentation lights keep the stone arch and roof
legible at launcher size. The scene is stored with Git LFS.

Expo uses `mobile/assets/images/icon.png` for iOS and the padded foreground,
background and single-color artwork in `android-icon-*.png` for Android. The web
favicon uses the same render. Native icon updates require a rebuild. See the
[launcher mask previews](../images/springhouse-app-icon-preview.png).

## Animated water

Transmissive, view-dependent water that changes shape can't be baked into a
texture, so the water is replayed live over the baked model:

- **Baked:** everything except the `Spring water · animated` collection, which
  the light bake and the poster leave out. The water is a surprise for people
  who let the 3D view load: it starts from the beginning of the loop, so the
  stream begins and the pool spreads after the model appears.
- **Exported separately** to `springhouse-water.glb` (about 2.7 MB): each water
  mesh resampled into glTF morph targets at a few keys per second (pool 1,
  basin 2, outlet and throat 4, air beads 6), from the file's shape-key
  animation. Each vertex also stores the ground height beneath it
  (`_GROUND`), found by casting down from just above its lowest point.
- **Drawn live:** the viewer cross-fades neighbouring morph targets to loop the
  animation (about 44 seconds), starting from its beginning. Water is
  glossy, reflects the scene's lights and scrolls a generated ripple normal
  map. The pool and basin fade by their live depth above the ground (clear
  below 3 mm, darkest from 6 cm), so thin sheets show the ground through them as
  Cycles renders them, and deeper water reads dark.
- The view keeps drawing while water flows, pauses while the app is in the
  background, and holds the first frame (no water) when Reduce Motion is on.

The pool and basin must move only vertically for the depth fade to hold, and
each water mesh must keep its vertex count through the loop.

## Baking

Run from the repository root (`DATA_ROOT=` points at another checkout's
`data/` folder):

```bash
tools/model-orbit/bake-model.sh springhouse
```

(`tools/model-orbit/bake-springhouse.sh` is a shortcut.) The steps, options and
output match the boilerhouse bake; parts go to `.work/springhouse-bake/` and the
model to `mobile/assets/models/springhouse.glb`, `springhouse.json` and
`springhouse-poster.webp`.

The five groups are the scene's collections: the springhouse and its interior
(4096² atlas, for the 3072 × 4096 photo-textured façade), and the roof, the
retaining walls, the steps and boardwalk, and the terrain (2048² each). That is
about 195–440 texels per metre. With 42 objects (the boiler has about 770),
each bake pass starts quickly: a quarter-size test (`SCALE=0.25 SAMPLES=64`)
took 6 minutes. The full run has not been timed yet.
