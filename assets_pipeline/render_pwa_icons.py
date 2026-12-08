import os
import bpy
from mathutils import Vector

GLB_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"
ICONS_DIR = r"C:\IA\RUN3D\public\icons"


def main():
    os.makedirs(ICONS_DIR, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=GLB_PATH)

    arm_obj = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    arm_obj.animation_data.action = bpy.data.actions['Idle']
    bpy.context.scene.frame_set(15)

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 24
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'

    # Fundo quente dourado/terracota do Sertão (combinando com #d97736 theme-color)
    world = bpy.data.worlds.new("IconWorld")
    scene.world = world
    nodes = world.node_tree.nodes
    bg = nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.85, 0.48, 0.21, 1.0)
        bg.inputs[1].default_value = 1.15

    # Iluminação frontal simpática
    bpy.ops.object.light_add(type='SUN', location=(2.2, -3.5, 4.0))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = (0.7, 0.2, 0.35)

    bpy.ops.object.light_add(type='POINT', location=(-1.4, -2.5, 1.4))
    fill = bpy.context.active_object
    fill.data.energy = 90.0

    # Câmera focando busto + chapéu com folga segura para recorte circular/maskable
    target = Vector((0.0, 0.0, 1.07))
    cam_pos = Vector((0.18, -1.68, 1.12))
    bpy.ops.object.camera_add(location=cam_pos)
    cam = bpy.context.active_object
    cam.data.lens = 42
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    icon_512 = os.path.join(ICONS_DIR, "icon-512.png")
    scene.render.filepath = icon_512
    bpy.ops.render.render(write_still=True)

    # Gera versões 192x192 (Android) e 180x180 (iOS Apple Touch Icon)
    img = bpy.data.images.load(icon_512)
    for fname, size in [("icon-192.png", 192), ("apple-touch-icon.png", 180)]:
        copy = img.copy()
        copy.scale(size, size)
        out_path = os.path.join(ICONS_DIR, fname)
        copy.filepath_raw = out_path
        copy.file_format = 'PNG'
        copy.save()
        print(f"Ícone PWA gerado: {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()

