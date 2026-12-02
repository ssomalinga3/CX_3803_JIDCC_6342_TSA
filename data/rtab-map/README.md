# Cascade Springs 3D model sources

These RTAB-Map captures and Blender projects preserve the source material for
the Boilerhouse and Springhouse reconstructions.

| Landmark    | RTAB-Map capture   | Blender projects                                         |
| ----------- | ------------------ | -------------------------------------------------------- |
| Boilerhouse | `260924-150940.db` | [Boilerhouse models and previews](boiler/README.md)      |
| Springhouse | `260924-151514.db` | [Springhouse models and previews](springhouse/README.md) |

The RTAB-Map databases contain the original RGB and depth frames and mapping
data. Open a database in RTAB-Map Database Viewer to inspect the capture.
The Blender guides describe the presentation cameras, reconstruction
revisions and animated Springhouse water loop.

The databases and Blender projects use Git LFS. If your checkout has pointer
files, install Git LFS and run these commands from the repository root:

```sh
git lfs install
git lfs pull --include="data/rtab-map/**" --exclude=""
```

The app uses the baked models in `mobile/assets/models/`. See the [Boilerhouse
bake](../../docs/development/boilerhouse-model.md) and [Springhouse
bake](../../docs/development/springhouse-model.md) guides to regenerate them.
