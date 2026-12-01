"""Bake a Blender scene into a lightweight, pre-lit glTF model for the app.

Run it through tools/model-orbit/bake-boilerhouse.sh. Each step is a separate
Blender process, because baking several groups in one session can crash
Blender (a segfault in selected-to-active ray setup after earlier groups):

  --poster-only --poster P.webp --meta M.json   render the poster and view
  --groups KEY --out parts/KEY.glb               bake one group to a part
  --merge parts/ --meta M.json --out FINAL.glb   join the parts and compress

For each collection group the script:
  1. realises modifiers so every object has its own mesh;
  2. makes a joined copy of the group (the bake target) with one texture atlas,
     unwrapped at a uniform texel density so large surfaces such as the
     graffiti casing get proportionally more pixels;
  3. bakes Cycles diffuse lighting (direct + indirect + colour, so soft shadows,
     bounce light and ambient occlusion) and roughness from the untouched
     originals onto that copy in a single "selected to active" pass, so
     procedural textures that depend on each object's own space stay exactly
     as rendered (baking each of ~770 objects separately is far slower);
  4. gives the copy one material: the baked light as an emissive texture, plus
     baked specular colour, roughness and occlusion so the phone adds live,
     view-dependent metal reflections of the scene's own lights.
The groups are exported as one Draco-compressed GLB with WebP textures. Before
baking, the presentation camera renders a transparent still that the app shows
while the model loads, and its view direction is saved so the 3D view opens at
the same angle.
"""

import argparse
import json
import math
import os
import sys
import tempfile
import time

import bpy
from mathutils import Vector

# Collection name -> (group key, default atlas size). Sizes balance detail
# against phone GPU memory (a 4096² RGBA texture is ~90 MB with mipmaps).
GROUPS = {
    # Boilerhouse (data/rtab-map/boiler)
    "Steel jacket and base": ("jacket", 4096),
    "Firebox and cleanouts": ("firebox", 2048),
    "Building services and flue": ("services", 2048),
    "Adjacent equipment": ("equipment", 1024),
    "Boilerhouse cutaway": ("cutaway", 4096),  # 146 m² of boards, block and floor
    # Springhouse (data/rtab-map/springhouse); the façade carries a 3072 × 4096 photo texture.
    "01 · Springhouse and interior": ("building", 4096),
    "02 · Swept roof slabs and ridge": ("roof", 2048),
    "03 · Retaining walls and coping": ("walls", 2048),
    "04 · Steps, landing and boardwalk": ("steps", 2048),
    "05 · Terrain section and drainage": ("terrain", 2048),
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", help="Output .glb path (a part, or the merged model)")
    p.add_argument("--poster-only", action="store_true", help="Only render the poster")
    p.add_argument("--meta", help="JSON with the poster view (written or merged)")
    p.add_argument("--merge", help="Directory of baked parts to join into --out")
    p.add_argument("--samples", type=int, default=256,
                   help="Cycles samples for the light bake (denoised afterwards)")
    p.add_argument("--no-denoise", action="store_true", help="Skip OpenImageDenoise")
    p.add_argument("--gloss-strength", type=float, default=0.2,
                   help="Share of the separately baked glossy light added to the diffuse light. "
                        "Glossy is baked as seen along each surface normal, which overstates the "
                        "sheen of large lights (1.0 looked milky). Live reflections in the viewer "
                        "add the view-dependent part; 0 bakes diffuse only")
    p.add_argument("--ao-strength", type=float, default=0.5,
                   help="0-1: how strongly baked ambient occlusion deepens contact shadows; 0 skips it")
    p.add_argument("--ao-distance", type=float, default=0.3, help="Metres the AO pass looks for occluders")
    p.add_argument("--max-unbaked", type=float, default=0.02,
                   help="Stop if more than this share of a group's used texture finds no surface "
                        "(measured on the albedo pass; unlit interior faces are legitimately black)")
    p.add_argument("--copy-inset", type=float, default=0.0,
                   help="Metres to shrink the bake copy inside the originals so it cannot block their light")
    p.add_argument("--device", choices=["GPU", "CPU"], default="GPU")
    p.add_argument("--size-scale", type=float, default=1.0,
                   help="Multiply every atlas size, e.g. 0.125 for a quick test")
    p.add_argument("--roughness-size", type=int, default=1024)
    p.add_argument("--quality", type=int, default=90, help="WebP texture quality")
    p.add_argument("--margin", type=int, default=16, help="Bake margin in pixels")
    p.add_argument("--island-margin", type=float, default=0.004,
                   help="UV spacing between islands, as a fraction of the atlas")
    p.add_argument("--hidden-reach", type=float, default=0.0,
                   help="Metres: delete faces whose every outward ray hits geometry this close. "
                        "Off by default: at 3 cm it deleted brick tops that show through mortar joints")
    p.add_argument("--cage-extrusion", type=float, default=0.01,
                   help="Metres the target surface is pushed out before casting bake rays")
    p.add_argument("--hide", default="Backdrop",
                   help="Comma-separated objects to leave out, if present")
    p.add_argument("--groups", default=None,
                   help="Comma-separated group keys to bake (default: all), e.g. jacket,firebox")
    p.add_argument("--debug", action="store_true", help="Log each source mesh before baking")
    p.add_argument("--no-draco", action="store_true", help="Skip Draco geometry compression")
    p.add_argument("--poster", default=None, help="Transparent WebP still from the scene camera")
    p.add_argument("--poster-width", type=int, default=1200)
    p.add_argument("--poster-aspect", type=float, default=None,
                   help="Poster width / height (default: the scene's render size)")
    p.add_argument("--hide-collections", default="",
                   help="Comma-separated collections whose objects (except lights) are left out, if present")
    p.add_argument("--camera", default=None,
                   help="Camera for the poster and opening view (default: the scene camera)")
    p.add_argument("--poster-frame", type=int, default=None,
                   help="Scene frame for the poster (animated scenes)")
    p.add_argument("--water", default=None,
                   help="Export this collection's shape-key animation as a morph-target GLB to --out")
    p.add_argument("--water-rates", default="",
                   help="Morph keys per second for water meshes, e.g. 'pool=1,basin=2'; "
                        "a mesh whose name contains the key gets that rate (default 4)")
    return p.parse_args(argv)


def clock(seconds):
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


class Progress:
    """Prints `BAKE step n/N` lines with elapsed time and a remaining estimate."""

    def __init__(self, weights):
        self.weights = weights  # step name -> relative cost
        self.total = sum(weights.values())
        self.done = 0.0
        self.started = time.monotonic()
        self.count = 0

    def step(self, name):
        self.count += 1
        self.done += self.weights[name]
        elapsed = time.monotonic() - self.started
        left = elapsed / self.done * (self.total - self.done)
        print(
            f"BAKE {self.count}/{len(self.weights)} {name}"
            f" · elapsed {clock(elapsed)} · about {clock(left)} left",
            flush=True,
        )


def configure_cycles(scene, args):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    # A diffuse-light bake gains little from long glossy paths or caustics,
    # which dominate the cost of this scene's procedural materials.
    c = scene.cycles
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 4, 3, 1
    c.transmission_bounces, c.transparent_max_bounces = 2, 4
    c.caustics_reflective = c.caustics_refractive = False
    scene.cycles.use_denoising = False  # bakes are not denoised; use enough samples
    scene.render.bake.margin = args.margin
    scene.render.bake.margin_type = "EXTEND"
    scene.cycles.device = "CPU"
    if args.device == "GPU":
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            prefs.compute_device_type = "METAL"
            prefs.get_devices()
            for d in prefs.devices:
                d.use = True
            scene.cycles.device = "GPU"
        except Exception as exc:  # CPU fallback keeps the script portable
            print("GPU unavailable, baking on CPU:", exc, flush=True)


def select_only(objects, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objects[0]


# Object types that render as surfaces. Pipes, seams and door latches are
# bevelled curves; `realise` converts them to meshes before baking.
GEOMETRY = {"MESH", "CURVE"}


def collect_groups(scene):
    groups = {}
    for o in scene.objects:
        if o.type not in GEOMETRY or o.hide_render or not o.visible_get():
            continue
        name = o.users_collection[0].name
        key, size = GROUPS.get(name, ("other", 1024))
        groups.setdefault(key, {"size": size, "objects": []})["objects"].append(o)
    return groups


def fill_empty_slots(objects):
    """Cycles skips faces whose material slot is empty; give them a neutral grey."""
    fallback = None
    for o in objects:
        if not o.material_slots:
            o.data.materials.append(None)
        for slot in o.material_slots:
            if slot.material is None:
                if fallback is None:
                    fallback = bpy.data.materials.new("Bake fallback grey")
                    fallback.diffuse_color = (0.5, 0.5, 0.5, 1)
                slot.material = fallback


def render_poster(scene, args):
    """Render the presentation camera's view and return its view direction."""
    camera = scene.camera
    forward = camera.matrix_world.to_quaternion() @ Vector((0, 0, -1))
    if args.poster:
        r = scene.render
        aspect = 1 / args.poster_aspect if args.poster_aspect else r.resolution_y / r.resolution_x
        r.resolution_x, r.resolution_percentage = args.poster_width, 100
        r.resolution_y = round(args.poster_width * aspect)
        r.film_transparent = True
        r.image_settings.file_format = "WEBP"
        r.image_settings.color_mode = "RGBA"
        r.image_settings.quality = args.quality
        r.filepath = os.path.abspath(args.poster)
        samples = scene.cycles.samples
        scene.cycles.samples, scene.cycles.use_denoising = 256, True
        bpy.ops.render.render(write_still=True)
        scene.cycles.samples, scene.cycles.use_denoising = samples, False
    # Blender is Z-up; glTF is Y-up (x, z, -y). Points from the model to the camera.
    return [round(-forward.x, 5), round(-forward.z, 5), round(forward.y, 5)], {
        "orthoScale": camera.data.ortho_scale if camera.data.type == "ORTHO" else None,
        "aspect": scene.render.resolution_x / scene.render.resolution_y,
        **(poster_framing(args.poster) if args.poster else {}),
    }


def poster_framing(path):
    """The model's outline in the poster: size and centre as shares of width and height.

    The viewer opens its camera framed the same way, so the poster hands over
    to the 3D view without a jump. Rows are measured from the top.
    """
    import numpy as np

    image = bpy.data.images.load(os.path.abspath(path))
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    bpy.data.images.remove(image)
    alpha = px.reshape(h, w, 4)[::-1, :, 3] > 8 / 255  # Blender stores rows bottom-up
    rows, cols = np.flatnonzero(alpha.any(axis=1)), np.flatnonzero(alpha.any(axis=0))
    x0, x1, y0, y1 = cols[0], cols[-1] + 1, rows[0], rows[-1] + 1
    return {
        "fill": [round(float(x1 - x0) / w, 4), round(float(y1 - y0) / h, 4)],
        "center": [round(float(x0 + x1) / 2 / w, 4), round(float(y0 + y1) / 2 / h, 4)],
    }


def realise(objects):
    """Apply modifiers and turn curves into meshes. Call `single_user` on every group first.

    The curves' materials use Object texture coordinates, which conversion keeps,
    so the converted pipes bake exactly as rendered.
    """
    select_only(objects)
    bpy.ops.object.convert(target="MESH")


def single_user(objects):
    """Give every object its own mesh before any modifiers are applied.

    Linked duplicates can span groups; applying modifiers through one user of a
    shared mesh leaves the others' cached geometry invalid, which crashes the
    later bake of the group that still uses it.
    """
    for o in objects:
        if o.data.users > 1:
            o.data = o.data.copy()


# Cycles ray visibility; the bake target overlaps its sources exactly and must
# never block, light or shadow them.
RAY_VISIBILITY = (
    "visible_camera", "visible_diffuse", "visible_glossy",
    "visible_transmission", "visible_volume_scatter", "visible_shadow",
)


def scene_bvh(scene):
    """One ray-cast tree of every rendered mesh, in world space."""
    from mathutils.bvhtree import BVHTree

    depsgraph = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in scene.objects:
        if o.type not in GEOMETRY or o.hide_render or not o.visible_get():
            continue
        evaluated = o.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        base = len(verts)
        m = o.matrix_world
        verts.extend(m @ v.co for v in mesh.vertices)
        polys.extend([base + i for i in p.vertices] for p in mesh.polygons)
        evaluated.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys, epsilon=0.0)


def hemisphere(count=24):
    """Fixed, evenly spread unit directions around +Z (deterministic results)."""
    golden = math.pi * (3 - math.sqrt(5))
    dirs = []
    for i in range(count):
        z = 0.05 + 0.95 * (i + 0.5) / count  # skip grazing angles along the surface
        r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(i * golden), r * math.sin(i * golden), z)))
    return dirs


def cull_hidden_faces(target, bvh, reach):
    """Delete faces enclosed by nearby geometry (every outward ray hits within `reach`).

    Bricks touching bricks, parts against the casing and similar contact faces
    can never be seen, yet would take most of the atlas and bleed black into
    visible neighbours through mipmaps.
    """
    import bmesh

    dirs = hemisphere()
    bm = bmesh.new()
    bm.from_mesh(target.data)
    m = target.matrix_world
    hidden = []
    for face in bm.faces:
        normal = (m.to_3x3() @ face.normal).normalized()
        if normal.length == 0:
            continue
        origin = m @ face.calc_center_median() + normal * 1e-4
        basis = normal.to_track_quat("Z", "Y")
        if all(
            (hit := bvh.ray_cast(origin, basis @ d, reach))[0] is not None for d in dirs
        ):
            hidden.append(face)
    bmesh.ops.delete(bm, geom=hidden, context="FACES")
    bm.to_mesh(target.data)
    bm.free()
    return len(hidden)


def unbaked_fraction(target, image, resolution=512):
    """Share of the texels `target` actually uses that the bake left pure black.

    A texel stays exactly zero when no light reaches its surface or its ray
    finds no source, which shows on the phone as an untextured black face.
    Rasterizes the `bake` UV layout at `resolution` and samples the image there.
    """
    import numpy as np

    mesh = target.data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers["bake"].data
    coords = np.empty(len(uv) * 2, dtype=np.float32)
    uv.foreach_get("uv", coords)
    coords = coords.reshape(-1, 2) * resolution
    tris = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("loops", tris)
    covered = np.zeros((resolution, resolution), dtype=bool)
    for a, b, c in coords[tris.reshape(-1, 3)]:
        lo = np.floor(np.minimum(np.minimum(a, b), c)).astype(int).clip(0, resolution - 1)
        hi = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int).clip(0, resolution - 1)
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12:
            continue
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        covered[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1] |= (w0 >= 0) & (w1 >= 0) & (w0 + w1 <= 1)
    if not covered.any():
        return 1.0
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    step_y, step_x = max(1, h // resolution), max(1, w // resolution)
    sampled = px.reshape(h, w, 4)[step_y // 2 :: step_y, step_x // 2 :: step_x, :3]
    black = sampled[:resolution, :resolution].max(axis=2) == 0.0
    return float(black[covered[: black.shape[0], : black.shape[1]]].mean())


def add_scaled(light, extra, strength):
    """light += strength * extra (RGB), in place."""
    import numpy as np

    n = light.size[0] * light.size[1] * 4
    lp, ep = np.empty(n, dtype=np.float32), np.empty(n, dtype=np.float32)
    light.pixels.foreach_get(lp)
    extra.pixels.foreach_get(ep)
    lp, ep = lp.reshape(-1, 4), ep.reshape(-1, 4)
    lp[:, :3] += strength * ep[:, :3]
    light.pixels.foreach_set(lp.ravel())


def apply_ao(light, ao, strength):
    """Deepen contact shadows: multiply the light by AO blended toward 1."""
    import numpy as np

    n = light.size[0] * light.size[1] * 4
    lp, ap = np.empty(n, dtype=np.float32), np.empty(n, dtype=np.float32)
    light.pixels.foreach_get(lp)
    ao.pixels.foreach_get(ap)
    lp, ap = lp.reshape(-1, 4), ap.reshape(-1, 4)
    lp[:, :3] *= (1.0 - strength) + strength * ap[:, :1]
    light.pixels.foreach_set(lp.ravel())


def specular_emission(objects):
    """Make every source material emit its specular colour (glTF F0) instead of shading.

    F0 is the base colour for metal and 4% grey for dielectrics, mixed by the
    metallic input. Baking EMIT then records it from the untouched procedural
    materials. Only for the end of a group's bakes: the materials stay swapped.
    """
    mats = {s.material for o in objects for s in o.material_slots if s.material}
    for mat in mats:
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        for bsdf in [n for n in nodes if n.type == "BSDF_PRINCIPLED"]:
            mix = nodes.new("ShaderNodeMix")
            mix.data_type, mix.blend_type = "RGBA", "MIX"
            factor, a, b = mix.inputs[0], mix.inputs[6], mix.inputs[7]
            a.default_value = (0.04, 0.04, 0.04, 1)
            for src, dst in ((bsdf.inputs["Metallic"], factor), (bsdf.inputs["Base Color"], b)):
                if src.is_linked:
                    links.new(src.links[0].from_socket, dst)
                else:
                    dst.default_value = src.default_value
            emit = nodes.new("ShaderNodeEmission")
            links.new(mix.outputs[2], emit.inputs["Color"])
            for link in list(bsdf.outputs["BSDF"].links):
                links.new(emit.outputs["Emission"], link.to_socket)


def pack_orm(key, ao, roughness):
    """glTF occlusion-roughness-metallic texture: R = AO, G = roughness, B = 1 (metal).

    Every surface is shaded as metal with its own specular colour (see
    `specular_emission`), so dielectrics reflect a correct 4% and metal its tint.
    """
    import numpy as np

    w, h = roughness.size
    rp, ap = np.empty(w * h * 4, dtype=np.float32), np.empty(w * h * 4, dtype=np.float32)
    roughness.pixels.foreach_get(rp)
    ao.pixels.foreach_get(ap)
    rp, ap = rp.reshape(-1, 4), ap.reshape(-1, 4)
    out = np.ones_like(rp)
    out[:, 0], out[:, 1] = ap[:, 0], rp[:, 0]
    orm = bpy.data.images.new(f"{key}_orm", w, h, is_data=True)
    orm.colorspace_settings.name = "Non-Color"
    orm.pixels.foreach_set(out.ravel())
    return save_png(orm)


def save_png(image):
    image.filepath_raw = os.path.join(tempfile.gettempdir(), f"{image.name}.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image


def scene_lights(scene):
    """The scene's lights and sky for the viewer's reflections, glTF Y-up.

    Radiance is relative to the brightest light. Area lights emit along their
    local -Z axis.
    """
    def gltf(v):
        return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]

    lights = []
    for o in scene.objects:
        if o.type != "LIGHT" or o.hide_render or o.data.type != "AREA":
            continue
        d = o.data
        sx, sy = d.size, d.size_y if d.shape in {"RECTANGLE", "ELLIPSE"} else d.size
        area = sx * sy * (math.pi / 4 if d.shape in {"DISK", "ELLIPSE"} else 1)
        m = o.matrix_world
        lights.append({
            "name": o.name,
            "position": gltf(m.translation),
            "direction": gltf((m.to_3x3() @ Vector((0, 0, -1))).normalized()),
            "up": gltf((m.to_3x3() @ Vector((0, 1, 0))).normalized()),
            "size": [round(sx * o.scale.x, 3), round(sy * o.scale.y, 3)],
            "disk": d.shape in {"DISK", "ELLIPSE"},
            "radiance": [d.energy * c / (math.pi * area) for c in d.color],
        })
    sky = [0.0, 0.0, 0.0]
    world = scene.world
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None) if world else None
    if bg:
        sky = [bg.inputs["Strength"].default_value * c for c in bg.inputs["Color"].default_value[:3]]
    peak = max([max(l["radiance"]) for l in lights] + [max(sky), 1e-6])
    for l in lights:
        l["radiance"] = [round(c / peak, 5) for c in l["radiance"]]
    return {"lights": lights, "sky": [round(c / peak, 6) for c in sky]}


def make_target(key, objects, island_margin, bvh=None, reach=0.0, inset=0.0):
    """A joined copy of the group with one uniform-density `bake` UV atlas."""
    select_only(objects)
    bpy.ops.object.duplicate()
    bpy.ops.object.join()
    target = bpy.context.view_layer.objects.active
    target.name = key
    if bvh is not None and reach > 0:
        culled = cull_hidden_faces(target, bvh, reach)
        print(f"BAKE note: {key} dropped {culled} enclosed faces of "
              f"{culled + len(target.data.polygons)}", flush=True)
    for flag in RAY_VISIBILITY:
        setattr(target, flag, False)
    fill_empty_slots([target])
    if inset > 0:
        # Sit the copy just inside the originals so it cannot shadow them.
        mod = target.modifiers.new("inset", "DISPLACE")
        mod.strength, mod.mid_level, mod.direction = -inset, 0.0, "NORMAL"
        select_only([target])
        bpy.ops.object.modifier_apply(modifier=mod.name)
    uvs = target.data.uv_layers
    for layer in list(uvs):  # the originals keep their UVs for shading
        uvs.remove(layer)
    uvs.new(name="bake")
    select_only([target])
    scene = bpy.context.scene
    scene.tool_settings.use_uv_select_sync = True  # UV ops act on every face
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=island_margin)
    bpy.ops.uv.average_islands_scale()  # equal texels per square metre
    bpy.ops.uv.pack_islands(margin=island_margin, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    return target


def set_bake_target(target, image):
    for mat in {s.material for s in target.material_slots if s.material}:
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        node = nodes.get("__bake_target") or nodes.new("ShaderNodeTexImage")
        node.name = "__bake_target"
        node.image = image
        for n in nodes:
            n.select = False
        node.select = True
        nodes.active = node


def bake(scene, sources, target, image, bake_type, extrusion, samples, **kwargs):
    """Bake the sources onto `target`'s atlas in one selected-to-active pass."""
    set_bake_target(target, image)
    select_only(sources + [target], active=target)
    scene.cycles.samples = samples
    bpy.ops.object.bake(
        type=bake_type,
        use_selected_to_active=True,
        use_cage=False,
        cage_extrusion=extrusion,
        max_ray_distance=extrusion * 2,
        use_clear=True,
        target="IMAGE_TEXTURES",
        **kwargs,
    )
    return image


def denoise(light, albedo):
    """Denoise a float light bake with OpenImageDenoise, guided by the albedo.

    The albedo guide keeps texture detail (graffiti, rust, mortar) sharp while
    the lighting noise is removed. Runs the compositor in a throwaway scene.
    """
    # One compositor scene is reused for every group; creating and deleting a
    # scene per group between bakes is not safe in Blender.
    scene = bpy.data.scenes.get("Denoise bake")
    if scene is None:
        scene = bpy.data.scenes.new("Denoise bake")
        tree = bpy.data.node_groups.new("Denoise bake", "CompositorNodeTree")
        scene.compositing_node_group = tree
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        image_node = tree.nodes.new("CompositorNodeImage")
        image_node.name = "light"
        albedo_node = tree.nodes.new("CompositorNodeImage")
        albedo_node.name = "albedo"
        node = tree.nodes.new("CompositorNodeDenoise")
        out = tree.nodes.new("NodeGroupOutput")
        tree.links.new(image_node.outputs["Image"], node.inputs["Image"])
        tree.links.new(albedo_node.outputs["Image"], node.inputs["Albedo"])
        tree.links.new(node.outputs["Image"], out.inputs[0])
    tree = scene.compositing_node_group
    tree.nodes["light"].image = light
    tree.nodes["albedo"].image = albedo
    w, h = light.size
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.resolution_percentage = 100
    settings = scene.render.image_settings
    settings.file_format, settings.color_depth = "OPEN_EXR", "32"
    path = os.path.join(tempfile.gettempdir(), f"{light.name} denoised.exr")
    scene.render.filepath = path
    window_scene = bpy.context.window.scene if bpy.context.window else None
    if bpy.context.window:
        bpy.context.window.scene = scene
    bpy.ops.render.render(write_still=True, scene=scene.name)
    if window_scene:
        bpy.context.window.scene = window_scene
    result = bpy.data.images.load(path)
    result.colorspace_settings.name = light.colorspace_settings.name
    return result


def save_display(scene, image):
    """Save a float image through the scene's colour management (AgX look)."""
    path = os.path.join(tempfile.gettempdir(), f"{image.name} display.png")
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.color_depth = "PNG", "RGB", "8"
    image.save_render(path, scene=scene)
    result = bpy.data.images.load(path)
    result.colorspace_settings.name = "sRGB"
    result.pack()
    return result


def gltf_output_group():
    """The node group the glTF exporter reads the occlusion texture from."""
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return group


def baked_material(key, color, specular, orm):
    """Baked light as emission; specular colour, roughness and occlusion for live reflections.

    The emission texture is already display-referred (see bake) and the viewer
    shows it unlit and untone-mapped. Base colour holds the specular colour
    with metallic 1, so the only live shading is the reflection of the scene's
    lights, tinted for metal and a faint 4% for everything else.
    """
    mat = bpy.data.materials.new(f"{key} · baked")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Emission Strength"].default_value = 1.0
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "bake"

    def texture(image):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(uv.outputs["UV"], tex.inputs["Vector"])
        return tex

    links.new(texture(color).outputs["Color"], bsdf.inputs["Emission Color"])
    links.new(texture(specular).outputs["Color"], bsdf.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(texture(orm).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(split.outputs["Blue"], bsdf.inputs["Metallic"])
    out = nodes.new("ShaderNodeGroup")
    out.node_tree = gltf_output_group()
    links.new(split.outputs["Red"], out.inputs["Occlusion"])
    return mat


def finish(key, target, color, specular, orm):
    """Give the bake target its single baked material."""
    target.data.uv_layers["bake"].active_render = True
    target.data.materials.clear()
    target.data.materials.append(baked_material(key, color, specular, orm))
    return target


def export_glb(path, draco, image_format, quality):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(path),
        export_format="GLB",
        use_selection=True,
        # The source file shares its boiler collections with a photo-guide
        # scene; without this each part would carry a second copy.
        use_active_scene=True,
        export_image_format=image_format,
        export_image_quality=quality,
        export_texcoords=True,
        export_normals=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_yup=True,
        export_draco_mesh_compression_enable=draco,
        export_draco_mesh_compression_level=7,
    )


def merge(args):
    """Join baked parts into the final Draco-compressed, WebP-textured model."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = sorted(f for f in os.listdir(args.merge) if f.endswith(".glb"))
    stats = {}
    for name in parts:
        bpy.ops.import_scene.gltf(filepath=os.path.join(args.merge, name))
        with open(os.path.join(args.merge, name[:-4] + ".json")) as f:
            stats.update(json.load(f)["groups"])
    # Parts baked before use_active_scene may also hold inactive-scene copies.
    select_only([o for o in bpy.context.view_layer.objects if o.type == "MESH"])
    export_glb(args.out, not args.no_draco, "WEBP", args.quality)
    with open(args.meta) as f:
        meta = json.load(f)
    meta.update({"groups": stats, "bytes": os.path.getsize(args.out)})
    with open(os.path.splitext(args.out)[0] + ".json", "w") as f:
        json.dump(meta, f, indent=2)
        f.write("\n")
    print(f"BAKE wrote {args.out} ({os.path.getsize(args.out) / 1e6:.1f} MB)", flush=True)


def export_water(scene, args):
    """Export an animated collection as glTF morph targets the viewer loops.

    The source animates water with one shape key every few frames. Each mesh is
    resampled at a modest rate (keys per second) into a new mesh whose morph
    targets are those frames; the viewer cross-fades neighbouring targets in
    time. The first target is the base, and the loop wraps from the last
    target back to it. Writes `<out>.json`-style details into --meta.
    """
    rates = dict(pair.split("=") for pair in filter(None, args.water_rates.split(",")))
    fps = scene.render.fps / scene.render.fps_base
    duration = (scene.frame_end - scene.frame_start + 1) / fps
    sources = [o for o in bpy.data.collections[args.water].all_objects
               if o.type == "MESH" and not o.hide_render]
    # Depth below each water vertex, to the scene without water: thin sheets of
    # transmissive water read as the ground beneath, deep water as dark water.
    for o in sources:
        o.hide_render = True
    ground = scene_bvh(scene)
    for o in sources:
        o.hide_render = False
    exported, details = [], []
    for o in sources:
        rate = next((float(v) for k, v in rates.items() if k.lower() in o.name.lower()), 4.0)
        count = max(2, round(duration * rate))
        frames = [scene.frame_start + i * duration * fps / count for i in range(count)]
        shapes = []
        for frame in frames:
            scene.frame_set(int(frame), subframe=frame % 1)
            mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            shapes.append([o.matrix_world @ v.co for v in mesh.vertices])
            o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
        scene.frame_set(scene.frame_start)
        # A plain mesh (no shape keys) in world space; morph target i is frame i.
        base = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        copy = bpy.data.objects.new(f"water: {o.name}", base)
        scene.collection.objects.link(copy)
        for v, co in zip(copy.data.vertices, shapes[0]):
            v.co = co
        copy.shape_key_add(name="Basis", from_mix=False)
        for i, coords in enumerate(shapes):
            key = copy.shape_key_add(name=f"t{i}", from_mix=False)
            for point, co in zip(key.data, coords):
                point.co = co
        # Ground height under each vertex (custom attribute _GROUND, metres, glTF
        # Y-up). The viewer fades the water by its live depth above this, so
        # thin sheets show the ground through them as in the render. Cast down
        # from 2 cm above the lowest the vertex gets (dry vertices rest just under
        # the ground), which stays below overhangs such as the front step.
        ground_height = copy.data.attributes.new("_ground", "FLOAT", "POINT")  # exported when prefixed _
        for vi in range(len(copy.data.vertices)):
            low = min(coords[vi].z for coords in shapes) + 0.02
            origin = Vector((shapes[0][vi].x, shapes[0][vi].y, low))
            location, _, _, _ = ground.ray_cast(origin, Vector((0, 0, -1)), 5.0)
            ground_height.data[vi].value = location.z if location is not None else -100.0
        # Tint and gloss for the viewer, which draws its own water material.
        for slot in copy.material_slots:
            src = slot.material
            mat = bpy.data.materials.new(f"water · {src.name if src else 'plain'}")
            mat.use_nodes = True
            bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            sb = src and src.node_tree and next(
                (n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if sb:
                bsdf.inputs["Base Color"].default_value = sb.inputs["Base Color"].default_value
                bsdf.inputs["Roughness"].default_value = sb.inputs["Roughness"].default_value
            slot.material = mat
        exported.append(copy)
        details.append({"name": copy.name, "keys": count, "vertices": len(copy.data.vertices)})
        print(f"BAKE water {o.name}: {count} keys, {len(copy.data.vertices)} vertices", flush=True)
    select_only(exported)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(args.out), export_format="GLB", use_selection=True,
        use_active_scene=True, export_morph=True, export_morph_normal=False,
        export_animations=False, export_apply=False, export_yup=True,
        export_texcoords=False, export_normals=True, export_cameras=False, export_lights=False,
        export_attributes=True,
    )
    with open(args.meta) as f:
        meta = json.load(f)
    meta["water"] = {"duration": duration, "meshes": details}
    with open(args.meta, "w") as f:
        json.dump(meta, f, indent=2)
    print(f"BAKE wrote {args.out} ({os.path.getsize(args.out) / 1e6:.1f} MB)", flush=True)


def main():
    args = parse_args()
    if args.merge:
        return merge(args)
    scene = bpy.context.scene
    # Lights inside a hidden collection keep shining (the water's own lights
    # light the stone around it); name them in --hide to turn them off.
    hidden = [o.name for c in filter(None, args.hide_collections.split(","))
              if c in bpy.data.collections for o in bpy.data.collections[c].all_objects
              if o.type != "LIGHT"]
    for name in [*filter(None, args.hide.split(",")), *hidden]:
        if name not in scene.objects:
            continue
        scene.objects[name].hide_render = True
        scene.objects[name].hide_set(True)
    if args.water:
        return export_water(scene, args)
    if args.camera:
        scene.camera = scene.objects[args.camera]
    if args.poster_frame is not None:
        scene.frame_set(args.poster_frame)
    configure_cycles(scene, args)
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    if args.poster_only:
        view_direction, poster_view = render_poster(scene, args)
        with open(args.meta, "w") as f:
            json.dump({
                "source": os.path.basename(bpy.data.filepath),
                "samples": args.samples,
                "denoised": not args.no_denoise,
                "glossStrength": args.gloss_strength,
                "aoStrength": args.ao_strength,
                "copyInset": args.copy_inset,
                "roughnessAtlas": max(64, int(args.roughness_size * args.size_scale)),
                "viewDirection": view_direction,
                "poster": {**poster_view, **({"time": round(
                    (scene.frame_current - scene.frame_start)
                    / (scene.render.fps / scene.render.fps_base), 3)}
                    if args.poster_frame is not None else {})},
                "environment": scene_lights(scene),
            }, f, indent=2)
        print("BAKE poster rendered", flush=True)
        return

    groups = collect_groups(scene)
    if args.groups:
        wanted = set(args.groups.split(","))
        unknown = wanted - groups.keys()
        if unknown:
            raise SystemExit(f"Unknown group(s): {', '.join(sorted(unknown))}; have {', '.join(groups)}")
        groups = {k: g for k, g in groups.items() if k in wanted}
    sizes = {k: max(64, int(g["size"] * args.size_scale)) for k, g in groups.items()}
    rough_size = max(64, int(args.roughness_size * args.size_scale))
    # Cost estimate: colour bakes dominate and scale with texel count.
    weights = {"prepare": 2.0}
    for k in groups:
        weights[f"{k} light"] = (sizes[k] ** 2 / 1024**2 * 4 + 1) * (2 if args.gloss_strength > 0 else 1)
        weights[f"{k} ao"] = 1.0 if args.ao_strength > 0 else 0.0
        weights[f"{k} denoise"] = 0.0 if args.no_denoise else 1.0
        weights[f"{k} roughness"] = 0.6
        weights[f"{k} reflections"] = 0.6
    weights["export"] = 1.0
    progress = Progress(weights)

    single_user([o for g in groups.values() for o in g["objects"]])
    for key, g in groups.items():
        realise(g["objects"])
        # Objects that end up with no faces (e.g. curve or empty-mesh helpers)
        # contribute nothing and crash Blender's selected-to-active ray setup.
        g["objects"] = [
            o for o in g["objects"] if o.name in scene.objects and len(o.data.polygons) > 0
        ]
        if args.debug:
            for o in g["objects"]:
                m = o.data
                print(f"DEBUG {key} {o.name!r} verts={len(m.vertices)} faces={len(m.polygons)}"
                      f" scale={tuple(round(v, 3) for v in o.scale)}", flush=True)
        bvh = scene_bvh(scene) if args.hidden_reach > 0 else None
        g["target"] = make_target(
            key, g["objects"], args.island_margin, bvh, args.hidden_reach, args.copy_inset
        )
    progress.step("prepare")

    joined, stats = [], {}
    for key, g in groups.items():
        size, target = sizes[key], g["target"]
        reach = args.cage_extrusion + args.copy_inset
        light = bpy.data.images.new(f"{key}_light", size, size, float_buffer=True)
        bake(scene, g["objects"], target, light, "DIFFUSE", reach, args.samples,
             pass_filter={"DIRECT", "INDIRECT", "COLOR"})
        if args.gloss_strength > 0:
            # Part of the metal's sheen: glossy is baked as seen along each normal.
            gloss = bpy.data.images.new(f"{key}_gloss", size, size, float_buffer=True)
            bake(scene, g["objects"], target, gloss, "GLOSSY", reach, args.samples,
                 pass_filter={"DIRECT", "INDIRECT", "COLOR"})
            add_scaled(light, gloss, args.gloss_strength)
        # Informational: enclosed faces (e.g. the inside of the casing) never see light.
        unlit = unbaked_fraction(target, light)
        progress.step(f"{key} light")
        if args.ao_strength > 0:
            scene.world.light_settings.distance = args.ao_distance
            ao = bpy.data.images.new(f"{key}_ao", size, size, float_buffer=True)
            bake(scene, g["objects"], target, ao, "AO", reach, 16)
            apply_ao(light, ao, args.ao_strength)
        progress.step(f"{key} ao")
        # The albedo pass guides the denoiser and is the coverage check: a texel
        # whose ray found no surface stays exactly zero even in surface colour.
        albedo = bpy.data.images.new(f"{key}_albedo", size, size, float_buffer=True)
        bake(scene, g["objects"], target, albedo, "DIFFUSE", reach, 4, pass_filter={"COLOR"})
        unbaked = unbaked_fraction(target, albedo)
        print(f"BAKE note: {key} surface found for {1 - unbaked:.1%} of used texture "
              f"({unlit:.0%} unlit, e.g. enclosed interiors)", flush=True)
        if unbaked > args.max_unbaked:
            raise SystemExit(
                f"{key}: {unbaked:.1%} of the used texture found no surface "
                f"(limit {args.max_unbaked:.0%}); stopping before wasting the rest of the run."
            )
        if not args.no_denoise:
            light = denoise(light, albedo)
        color = save_display(scene, light)
        progress.step(f"{key} denoise")
        rough = bpy.data.images.new(f"{key}_roughness", rough_size, rough_size, float_buffer=True)
        bake(scene, g["objects"], target, rough, "ROUGHNESS", reach, 4)
        progress.step(f"{key} roughness")
        # Occlusion keeps live reflections out of crevices and enclosed interiors.
        scene.world.light_settings.distance = args.ao_distance
        occlusion = bpy.data.images.new(f"{key}_occlusion", rough_size, rough_size, float_buffer=True)
        bake(scene, g["objects"], target, occlusion, "AO", reach, 16)
        orm = pack_orm(key, occlusion, rough)
        specular_emission(g["objects"])  # last: the source materials stay swapped
        specular = bpy.data.images.new(f"{key}_specular", rough_size, rough_size)
        bake(scene, g["objects"], target, specular, "EMIT", reach, 4)
        save_png(specular)
        progress.step(f"{key} reflections")
        stats[key] = {"objects": len(g["objects"]), "atlas": sizes[key],
                      "unbaked": round(unbaked, 4), "unlit": round(unlit, 4)}
        joined.append(finish(key, g["target"], color, specular, orm))

    # Parts stay lossless; the merge step compresses once.
    select_only(joined)
    export_glb(args.out, False, "AUTO", 100)
    with open(os.path.splitext(args.out)[0] + ".json", "w") as f:
        json.dump({"groups": stats}, f)
    progress.step("export")


main()
