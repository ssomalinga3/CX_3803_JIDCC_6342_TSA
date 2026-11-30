# Boilerhouse 3D model in the feature sheet

Tapping **Boilerhouse and Greenhouse Ruins** (`csnp-pdf-poi-boilerhouse`) on the
map opens the feature sheet with an interactive 3D model of the Kewanee boiler
above the details. Drag to orbit it and pinch to zoom. VoiceOver and TalkBack
treat the model as adjustable: swipe up or down to turn it 30°.

On the map, the boilerhouse shows a round badge with a miniature of the model
instead of the plain landmark dot, so features with a 3D view stand out. The
badge is made from the poster by `tools/model-orbit/make_marker.py` (the
command is in its docstring); rerun it if the presentation camera changes.

## How it works

The model is baked in Blender, then drawn live on the phone with three.js.

**Baking** — `tools/model-orbit/bake_model.py` processes
`data/rtab-map/boiler/cascade-springs-boiler.blend` (kept locally with the RTAB-Map captures; not committed) in five
groups (steel jacket and brick plinth, firebox, building services, adjacent
equipment and the boilerhouse cutaway). For each group it:

1. applies modifiers to the originals, leaving them in place, and converts
   curves to meshes (the bent pipes, casing seams and door latches are
   bevelled curves; their materials use Object coordinates, so conversion
   doesn't change them);
2. makes a joined copy (the bake target) and unwraps it into one texture atlas
   at a uniform texel density;
3. bakes Cycles diffuse light (direct and indirect light and colour, so soft
   shadows, bounce light and ambient occlusion) from the originals onto the
   copy in a single "selected to active" pass. The procedural materials
   depend on each object's own coordinates, so sampling the untouched
   originals keeps them exactly as rendered;
4. bakes glossy light separately and adds 20% of it (`--gloss-strength`).
   Glossy is baked as seen straight along each surface, which overstates
   large lights: the full amount looked milky, and none left the crown black.
   The viewer adds the view-dependent part as live reflections (below);
5. bakes ambient occlusion (30 cm reach) and deepens contact shadows with it at
   50% strength (`--ao-strength`);
6. bakes an albedo pass. It guides OpenImageDenoise, which removes sampling
   noise while keeping texture detail such as graffiti sharp. It also acts as
   the coverage check: if more than 2% of the used texture finds no surface,
   the run stops (`--max-unbaked`);
7. saves the light through the scene's colour management (AgX, Medium High
   Contrast), so the texture holds the presentation render's display colours;
8. bakes roughness and a 1024² occlusion pass into one glTF
   occlusion-roughness-metallic texture, and the specular colour (glTF F0:
   the base colour for metal, 4% grey otherwise, mixed by the metallic input)
   by temporarily turning every source material into an emitter of it;
9. gives the copy one material: the light as emission, the specular colour as
   base colour with metallic 1, roughness, and occlusion.

The `Backdrop` mesh is excluded. Empty material slots bake as neutral grey, and
objects without faces are skipped. The bake uses 4 light bounces with caustics
off.

About half of some groups' used texture is legitimately black. These are
enclosed surfaces, such as the inside of the steel casing, which never see
light. The bake reports this as the "unlit" share. An optional
`--hidden-reach` deletes enclosed faces to save texture space, but it is off:
at 3 cm it deleted brick tops that show through the mortar joints.

Atlas sizes are 4096² for the jacket (graffiti, casing and brick detail) and
the cutaway (146 m² of boards, concrete block and floor), 2048² for the
firebox and services, and 1024² for the equipment and every reflection map.
That gives about 270–480 texels per metre, except about 200 on the firebox,
much of whose area is enclosed. Decoded textures take roughly 290 MB of GPU
memory including mipmaps; mid-range Android phones are not yet verified.

**Viewing** — `ModelViewer` shows the poster at once, then reads the bundled
GLB with `expo-asset` and `expo-file-system`. The WebView page
(`model-viewer-html.ts`) holds only the renderer; once it posts `ready`, the app
injects the GLB as 512 KB base64 chunks, which the page reassembles. Android's
WebView loads multi-megabyte inline HTML as an empty page, so model data is never
inlined. The page runs three.js 0.187.0, packaged with its glTF
and Draco loaders, orbit controls and a studio environment map into
`mobile/assets/model-viewer/renderer.json` by
`mobile/scripts/package-model-renderer.mjs`. The baked light is drawn unlit and
untone-mapped. Live reflections come from an environment map of the scene's own
area lights, exported to the model's JSON when the poster renders and drawn
around the model as emissive panels. They are tinted by the baked specular
colour, blurred by the baked roughness and kept out of crevices by the baked
occlusion, so highlights move across the metal as the model turns. The camera opens along the presentation camera's direction, framed like the
poster: the bake records the model's outline in the poster (its size and centre,
`poster.fill` and `poster.center` in the JSON), and the viewer moves and distances
its camera until the model's outline on screen matches, so the swap from poster to
3D is seamless. The boiler's poster camera is orthographic, so the viewer uses a
long 10° lens for it (30° otherwise) to keep the shapes the same. The model has
no card or caption: it stands on the sheet above the details card, and the orbit
instructions are its accessibility hint. Frames are drawn only while the view moves,
including while damping settles, and at most one frame is ever queued. A
regression test checks that orbiting renders at most once per screen refresh.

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
tools/model-orbit/bake-model.sh boilerhouse
```

(`tools/model-orbit/bake-boilerhouse.sh` is a shortcut for the same command.)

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
denoising. A full run takes roughly 4–5 hours on an M-series MacBook Air (not
yet timed with the 4096² cutaway). The first GPU run compiles Cycles' kernels
for a few minutes. Set `SCALE=0.25 SAMPLES=64` for a quick preview at a quarter
of the texture size (about 1.5 hours, mostly fixed per-pass setup), or
`DEVICE=CPU` to bake on the CPU (much slower).
`GLOSS_STRENGTH=` and `AO_STRENGTH=` tune the look; try them on one group with
`BAKE_GROUPS=jacket` first. Commit the GLB, its JSON and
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
