# Boilerhouse 3D model in the feature sheet

Tapping **Boilerhouse and Greenhouse Ruins** (`csnp-pdf-poi-boilerhouse`) on the
map opens the feature sheet with an interactive 3D model of the Kewanee boiler
above the details. Drag to orbit it and pinch to zoom. VoiceOver and TalkBack
treat the model as adjustable: swipe up or down to turn it 30°.

## How it works

The model is baked in Blender, then drawn live on the phone with three.js.

**Baking** — `tools/model-orbit/bake_model.py` processes
`data/rtab-map/boiler/cascade-springs-boiler.blend` (kept locally with the RTAB-Map captures; not committed) in five
groups (steel jacket and brick plinth, firebox, building services, adjacent
equipment and the boilerhouse cutaway). For each group it:

1. applies modifiers to the originals, leaving them in place;
2. makes a joined copy (the bake target), drops faces that can never be seen
   (every outward ray hits geometry within 3 cm, such as where bricks touch),
   and unwraps it into one texture atlas at a uniform texel density;
3. bakes Cycles diffuse lighting (direct and indirect light and colour, so soft
   shadows, bounce light and ambient occlusion) from the originals onto the
   copy in a single "selected to active" pass. The procedural materials
   depend on each object's own coordinates, so sampling the untouched
   originals keeps them exactly as rendered;
4. bakes an albedo guide and denoises the light with OpenImageDenoise, which
   removes sampling noise while keeping texture detail such as graffiti sharp;
5. saves the light through the scene's colour management (AgX, Medium High
   Contrast), so the texture holds the presentation render's display colours;
6. bakes roughness and gives the copy one material.

The `Backdrop` mesh is excluded. Empty material slots bake as neutral grey, and
objects without faces are skipped. The bake uses 4 light bounces with caustics
off; the presentation render's long glossy paths add little to diffuse light.

Atlas sizes are 4096² for the jacket (graffiti, casing and brick detail),
2048² for the firebox, services and cutaway, and 1024² for the equipment and
every roughness map. Decoded textures take roughly 200 MB of GPU memory
including mipmaps.

Early versions packed every brick into tiny islands of a shared atlas, so on the
phone each brick face blended with black hidden faces and looked mottled. The
uniform texel density, wider island spacing and face culling fixed this.

**Viewing** — `ModelViewer` shows the poster at once, then reads the bundled
GLB with `expo-asset` and `expo-file-system` and passes it to a WebView page
(`model-viewer-html.ts`). The page runs three.js 0.187.0, packaged with its glTF
and Draco loaders, orbit controls and a studio environment map into
`mobile/assets/model-viewer/renderer.json` by
`mobile/scripts/package-model-renderer.mjs`. The baked light is drawn unlit and
untone-mapped. A neutral studio environment map adds the shine and reflections
that depend on the viewing angle, scaled by the baked roughness. These can't be
baked. The camera opens along the presentation camera's direction, so the swap
from poster to 3D is seamless. Frames are drawn only while the view moves,
including while damping settles.

Orbiting is limited to just above the ground so the slab's underside never
shows. Zoom goes from 0.45× to 1.6× the fitted distance, and panning is off.
Touching the model disables the sheet's scrolling until the finger lifts.

The page has a `default-src 'none'` content security policy, no network or file
access, and refuses navigation other than its own inline document. It talks to the app only through versioned,
session-scoped messages: `loaded`, `drag` and `error`. If WebGL, the model or the
renderer fails, or the model hasn't loaded within 20 seconds, the poster stays
with a **Retry** button. Everything is bundled, so the view works offline. No
native modules were added (`expo-asset` was already linked through `expo`), so
the existing development client works without a rebuild.

## Rebaking

Edit the `.blend` file, then run from the repository root:

```bash
tools/model-orbit/bake-boilerhouse.sh
```

Each step runs in a fresh Blender process: the poster, one process per group,
then a merge into `mobile/assets/models/boilerhouse.glb` (Draco geometry, WebP
textures) and `boilerhouse.json` (settings, atlas sizes and the opening view
direction). Baking several groups in one Blender session crashed Blender in
its selected-to-active setup, and separate processes avoid that. Finished
parts are kept in the git-ignored `.work/boilerhouse-bake/`, so
`BAKE_GROUPS=jacket` rebakes one group and merges it with the rest.

Each phase prints a line with the time elapsed and an estimate of the time
left. Blender prints nothing during a bake, so after 30 seconds without output
a status line names the phase still running (`HEARTBEAT=` changes the
interval). Polling for it does not slow the bake. A step that fails stops the
run with Blender's exit code.

The script uses the Metal GPU by default, with 256 samples per texel before
denoising. The first GPU run compiles Cycles' kernels for a few minutes. Set
`SCALE=0.25 SAMPLES=64` for a quick preview at a quarter of the texture size,
or `DEVICE=CPU` to bake on the CPU (much slower). Commit the GLB, its JSON and
the poster together.

After changing the pinned `three` version, repackage the renderer from
`mobile/`:

```bash
node scripts/package-model-renderer.mjs
```

`node scripts/package-model-renderer.mjs --check` fails if the packaged asset is
stale. To add a model for another feature, bake it with `bake_model.py` and add
it to `featureModel()` in `mobile/src/data/feature-models.ts` under the
feature's stable source ID.
