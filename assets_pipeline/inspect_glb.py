import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"C:\IA\RUN3D\public\models\lulinha.glb")

arm_obj = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
for tr in arm_obj.animation_data.nla_tracks:
    tr.mute = True
arm_obj.animation_data.action = bpy.data.actions['Idle']
bpy.context.scene.frame_set(1)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 16
scene.render.resolution_x = 384
scene.render.resolution_y = 384

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.93, 0.76, 0.55, 1.0)
bg.inputs[1].default_value = 1.0

bpy.ops.object.light_add(type='SUN', location=(2, -3, 4))
sun = bpy.context.active_object
sun.data.energy = 3.0
sun.rotation_euler = (0.7, 0.2, 0.4)

bpy.ops.object.light_add(type='POINT', location=(0, -2.5, 1.2))
fill = bpy.context.active_object
fill.data.energy = 100.0

bpy.ops.object.light_add(type='POINT', location=(0, 2.5, 1.2))
back_fill = bpy.context.active_object
back_fill.data.energy = 100.0

bpy.ops.object.camera_add()
cam = bpy.context.active_object
scene.camera = cam

out_dir = r"C:\Users\claudinei.lima\.gemini\antigravity\brain\9db6f302-c1e6-4440-9671-13fcf35ea882\scratch"
center = Vector((0, 0, 0.78))
dist = 2.4

views = [
    ("rig_front", center + Vector((0, -dist, 0.08))),
    ("rig_back", center + Vector((0, dist, 0.08))),
    ("rig_left", center + Vector((-dist, 0, 0.08))),
]

for name, pos in views:
    cam.location = pos
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f"{out_dir}\\{name}.png"
    bpy.ops.render.render(write_still=True)

for name, act_name, frame in [
    ("rig_run", "Run", 7),
    ("rig_jump", "Jump", 5),
    ("rig_slide", "Slide", 5),
    ("rig_celebrate", "Celebrate", 10),
]:
    arm_obj.animation_data.action = bpy.data.actions[act_name]
    bpy.context.scene.frame_set(frame)
    cam.location = center + Vector((0.6, -dist, 0.15))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f"{out_dir}\\{name}.png"
    bpy.ops.render.render(write_still=True)
