import math
import os
import bpy
from mathutils import Vector

RAW_PATH = r"C:\IA\RUN3D\assets_pipeline\lulinha_apose_raw.glb"
OUT_DIR = r"C:\Users\claudinei.lima\.gemini\antigravity\brain\9db6f302-c1e6-4440-9671-13fcf35ea882\scratch"


def point_camera_at(cam_obj, target):
    direction = target - cam_obj.location
    rot_quat = direction.to_track_quat('-Z', 'Y')
    cam_obj.rotation_euler = rot_quat.to_euler()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=RAW_PATH)
    bpy.context.view_layer.update()

    print("=== OBJECTS ===")
    meshes = []
    for obj in bpy.data.objects:
        print(f"OBJ: {obj.name} | type={obj.type} | parent={obj.parent.name if obj.parent else None} | loc={tuple(round(c, 4) for c in obj.location)}")
        if obj.type == 'MESH':
            meshes.append(obj)
            print(f"  verts={len(obj.data.vertices)}, polys={len(obj.data.polygons)}, mats={len(obj.data.materials)}, uvs={len(obj.data.uv_layers)}")

    print("=== IMAGES ===")
    for img in bpy.data.images:
        print(f"IMG: {img.name} | size={img.size[0]}x{img.size[1]} | packed={img.packed_file is not None}")

    print("=== MATERIALS ===")
    for mat in bpy.data.materials:
        print(f"MAT: {mat.name} | use_nodes={mat.use_nodes}")
        if mat.use_nodes:
            for node in mat.node_tree.nodes:
                if node.type == 'TEX_IMAGE' and node.image:
                    print(f"  TEX: {node.image.name}")

    # Collect world-space vertices from all meshes
    world_verts = []
    for m in meshes:
        mw = m.matrix_world
        for v in m.data.vertices:
            world_verts.append(mw @ v.co)

    xs = [v.x for v in world_verts]
    ys = [v.y for v in world_verts]
    zs = [v.z for v in world_verts]

    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    height = max_z - min_z
    center = Vector(((min_x + max_x) / 2.0, (min_y + max_y) / 2.0, (min_z + max_z) / 2.0))

    print("=== WORLD BBOX ===")
    print(f"X: {min_x:.4f} .. {max_x:.4f} (w={max_x - min_x:.4f})")
    print(f"Y: {min_y:.4f} .. {max_y:.4f} (d={max_y - min_y:.4f})")
    print(f"Z: {min_z:.4f} .. {max_z:.4f} (h={height:.4f})")
    print(f"CENTER: ({center.x:.4f}, {center.y:.4f}, {center.z:.4f})")

    print("=== Z SLICES (NORMALIZED TO H=1.56, Z=0..1.56) ===")
    scale = 1.56 / height
    norm_verts = [
        Vector(((v.x - center.x) * scale, (v.y - center.y) * scale, (v.z - min_z) * scale))
        for v in world_verts
    ]

    for i in range(20):
        z0 = i * (1.56 / 20.0)
        z1 = (i + 1) * (1.56 / 20.0)
        slice_v = [v for v in norm_verts if z0 <= v.z < z1]
        if slice_v:
            sxs = [v.x for v in slice_v]
            sys = [v.y for v in slice_v]
            print(f"Z[{z0:.2f}..{z1:.2f}]: n={len(slice_v):5d} | X[{min(sxs):+.3f}..{max(sxs):+.3f}] | Y[{min(sys):+.3f}..{max(sys):+.3f}]")

    # Setup Cycles CPU renderer for fast verification renders
    os.makedirs(OUT_DIR, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = 'PNG'

    world = bpy.data.worlds.new("InspectWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.78, 0.85, 0.92, 1.0)
        bg.inputs[1].default_value = 0.9

    # Three-point / ambient-friendly lighting from multiple directions
    for name, loc, energy in [
        ("SunFrontLeft", (-3.0, -4.0, 4.0), 2.5),
        ("SunBackRight", (3.0, 4.0, 4.0), 2.2),
    ]:
        ldata = bpy.data.lights.new(name=name, type='SUN')
        ldata.energy = energy
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        point_camera_at(lobj, center)

    cam_data = bpy.data.cameras.new("InspectCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("InspectCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    dist = max(height * 1.9, 3.2)
    views = [
        ("apose_negY", center + Vector((0.0, -dist, 0.08 * height))),
        ("apose_posY", center + Vector((0.0, dist, 0.08 * height))),
        ("apose_negX", center + Vector((-dist, 0.0, 0.08 * height))),
        ("apose_posX", center + Vector((dist, 0.0, 0.08 * height))),
    ]

    for vname, loc in views:
        cam_obj.location = loc
        point_camera_at(cam_obj, center)
        scene.render.filepath = os.path.join(OUT_DIR, f"{vname}.png")
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED: {scene.render.filepath}")


if __name__ == "__main__":
    main()

