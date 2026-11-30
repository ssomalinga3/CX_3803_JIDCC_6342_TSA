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
python3 tools/model-orbit/make_marker.py mobile/assets/models/springhouse-poster.webp mobile/assets/models/springhouse-marker 0.5 0.72 0.45
```

## Source

`data/rtab-map/springhouse/cascade-springs-springhouse-recovered-sides.blend`,
the current reconstruction described in that folder's README (kept locally with
the RTAB-Map captures; not committed). The bake uses the scene's three area
lights and its presentation camera. The `Matte ground • presentation only`
plane is left out of both the poster and the model.

## Baking

Run from the repository root:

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
