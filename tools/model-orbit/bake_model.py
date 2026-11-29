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
     the baked roughness so the phone can add live, view-dependent reflections
     from an environment map.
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
    "Steel jacket and base": ("jacket", 4096),
    "Firebox and cleanouts": ("firebox", 2048),
    "Building services and flue": ("services", 2048),
    "Adjacent equipment": ("equipment", 1024),
    "Boilerhouse cutaway": ("cutaway", 2048),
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
    p.add_argument("--device", choices=["GPU", "CPU"], default="GPU")
    p.add_argument("--size-scale", type=float, default=1.0,
                   help="Multiply every atlas size, e.g. 0.125 for a quick test")
    p.add_argument("--roughness-size", type=int, default=1024)
    p.add_argument("--quality", type=int, default=90, help="WebP texture quality")
    p.add_argument("--margin", type=int, default=16, help="Bake margin in pixels")
    p.add_argument("--island-margin", type=float, default=0.004,
                   help="UV spacing between islands, as a fraction of the atlas")
    p.add_argument("--hidden-reach", type=float, default=0.03,
                   help="Metres: a face whose every outward ray hits geometry this close "
                        "is enclosed (e.g. where bricks touch) and gets no texture space; 0 keeps all")
    p.add_argument("--cage-extrusion", type=float, default=0.01,
                   help="Metres the target surface is pushed out before casting bake rays")
    p.add_argument("--hide", default="Backdrop")
    p.add_argument("--groups", default=None,
                   help="Comma-separated group keys to bake (default: all), e.g. jacket,firebox")
    p.add_argument("--debug", action="store_true", help="Log each source mesh before baking")
    p.add_argument("--no-draco", action="store_true", help="Skip Draco geometry compression")
    p.add_argument("--poster", default=None, help="Transparent WebP still from the scene camera")
    p.add_argument("--poster-width", type=int, default=1200)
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


def collect_groups(scene):
    groups = {}
    for o in scene.objects:
        if o.type != "MESH" or o.hide_render or not o.visible_get():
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
        aspect = r.resolution_y / r.resolution_x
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
    }


def realise(objects):
    """Apply modifiers. Call `single_user` on every group first."""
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
        if o.type != "MESH" or o.hide_render or not o.visible_get():
            continue
        mesh = o.evaluated_get(depsgraph).data
        base = len(verts)
        m = o.matrix_world
        verts.extend(m @ v.co for v in mesh.vertices)
        polys.extend([base + i for i in p.vertices] for p in mesh.polygons)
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


def make_target(key, objects, island_margin, bvh=None, reach=0.0):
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


def baked_material(key, color, roughness):
    mat = bpy.data.materials.new(f"{key} · baked")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Strength"].default_value = 1.0
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "bake"
    # The colour texture is already display-referred (see bake); the viewer
    # shows it unlit and untone-mapped, adding only environment reflections.
    for image, socket in ((color, "Emission Color"), (roughness, "Roughness")):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(uv.outputs["UV"], tex.inputs["Vector"])
        links.new(tex.outputs["Color"], bsdf.inputs[socket])
    return mat


def finish(key, target, color, roughness):
    """Give the bake target its single baked material."""
    target.data.uv_layers["bake"].active_render = True
    target.data.materials.clear()
    target.data.materials.append(baked_material(key, color, roughness))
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


def main():
    args = parse_args()
    if args.merge:
        return merge(args)
    scene = bpy.context.scene
    for name in filter(None, args.hide.split(",")):
        scene.objects[name].hide_render = True
        scene.objects[name].hide_set(True)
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
                "roughnessAtlas": max(64, int(args.roughness_size * args.size_scale)),
                "viewDirection": view_direction,
                "poster": poster_view,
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
        weights[f"{k} light"] = sizes[k] ** 2 / 1024**2 * 4 + 1
        weights[f"{k} denoise"] = 0.0 if args.no_denoise else 1.0
        weights[f"{k} roughness"] = 0.6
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
        g["target"] = make_target(key, g["objects"], args.island_margin, bvh, args.hidden_reach)
    progress.step("prepare")

    joined, stats = [], {}
    for key, g in groups.items():
        size, target = sizes[key], g["target"]
        light = bpy.data.images.new(f"{key}_light", size, size, float_buffer=True)
        bake(scene, g["objects"], target, light, "DIFFUSE", args.cage_extrusion, args.samples,
             pass_filter={"DIRECT", "INDIRECT", "COLOR"})
        progress.step(f"{key} light")
        if not args.no_denoise:
            albedo = bpy.data.images.new(f"{key}_albedo", size, size, float_buffer=True)
            bake(scene, g["objects"], target, albedo, "DIFFUSE", args.cage_extrusion, 4,
                 pass_filter={"COLOR"})
            light = denoise(light, albedo)
        color = save_display(scene, light)
        progress.step(f"{key} denoise")
        rough = bpy.data.images.new(f"{key}_roughness", rough_size, rough_size, is_data=True)
        rough.colorspace_settings.name = "Non-Color"
        bake(scene, g["objects"], target, rough, "ROUGHNESS", args.cage_extrusion, 4)
        rough.filepath_raw = os.path.join(tempfile.gettempdir(), f"{key}_roughness.png")
        rough.file_format = "PNG"
        rough.save()
        rough.pack()
        progress.step(f"{key} roughness")
        stats[key] = {"objects": len(g["objects"]), "atlas": sizes[key]}
        joined.append(finish(key, g["target"], color, rough))

    # Parts stay lossless; the merge step compresses once.
    select_only(joined)
    export_glb(args.out, False, "AUTO", 100)
    with open(os.path.splitext(args.out)[0] + ".json", "w") as f:
        json.dump({"groups": stats}, f)
    progress.step("export")


main()
