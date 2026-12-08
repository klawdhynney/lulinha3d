import bpy
import math
import os
from mathutils import Vector, Matrix, Euler

INPUT_PATH = r"C:\IA\RUN3D\assets_pipeline\lulinha_official.glb"
OUTPUT_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"
TARGET_HEIGHT = 1.56


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def normalize_and_clean_mesh(mesh_obj):
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Limpa vértices duplicados mantendo UVs intactos (elimina rachaduras na deformação)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.00015)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh_obj.data.validate(verbose=False)

    verts = [v.co for v in mesh_obj.data.vertices]
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    torso_verts = [v for v in verts if -0.15 < (v.z - min_z) / (max_z - min_z) - 0.5 < 0.15]
    cx = (min(v.x for v in torso_verts) + max(v.x for v in torso_verts)) * 0.5 if torso_verts else 0.0
    cy = (min(v.y for v in torso_verts) + max(v.y for v in torso_verts)) * 0.5 if torso_verts else 0.0

    scale_factor = TARGET_HEIGHT / max(0.01, max_z - min_z)
    for v in mesh_obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale_factor
        v.co.y = (v.co.y - cy) * scale_factor
        v.co.z = (v.co.z - min_z) * scale_factor

    mesh_obj.data.update()


def create_custom_armature():
    """Esqueleto sob medida para lulinha_official.glb (tronco, cabeça e pernas/pés independentes)."""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm_obj = bpy.context.active_object
    arm_obj.name = "LulinhaArmature"
    amt = arm_obj.data
    amt.edit_bones.remove(amt.edit_bones[0])

    def add_bone(name, head_co, tail_co, parent_name=None, connect=False):
        b = amt.edit_bones.new(name)
        b.head = Vector(head_co)
        b.tail = Vector(tail_co)
        b.roll = 0.0
        if parent_name:
            b.parent = amt.edit_bones[parent_name]
            b.use_connect = connect
        return b

    # Coluna, ombros/peito (englobando braços na cintura de forma contínua) e cabeça
    add_bone("hips", (0, 0.0, 0.58), (0, 0.0, 0.69))
    add_bone("spine", (0, 0.0, 0.69), (0, 0.0, 0.80), "hips", True)
    add_bone("chest", (0, 0.0, 0.80), (0, 0.0, 0.90), "spine", True)
    add_bone("neck", (0, 0.0, 0.90), (0, 0.0, 0.98), "chest", True)
    add_bone("head", (0, 0.0, 0.98), (0, 0.0, 1.48), "neck", True)

    # Pernas e pés (totalmente livres e separados na malha)
    for side, sx in [("L", 1), ("R", -1)]:
        add_bone(f"thigh.{side}", (sx * 0.09, 0.0, 0.57), (sx * 0.13, 0.0, 0.35), "hips", False)
        add_bone(f"shin.{side}", (sx * 0.13, 0.0, 0.35), (sx * 0.16, 0.02, 0.12), f"thigh.{side}", True)
        add_bone(f"foot.{side}", (sx * 0.16, 0.02, 0.12), (sx * 0.18, -0.14, 0.03), f"shin.{side}", True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def assign_weights(mesh_obj, arm_obj):
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    try:
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        print("ARMATURE_AUTO aplicado com sucesso!")
    except Exception as e:
        print("ARMATURE_AUTO falhou, usando envelope:", e)
        bpy.ops.object.parent_set(type='ARMATURE_ENVELOPE')

    vg_head = mesh_obj.vertex_groups.get("head") or mesh_obj.vertex_groups.new(name="head")
    vg_chest = mesh_obj.vertex_groups.get("chest") or mesh_obj.vertex_groups.new(name="chest")
    vg_hips = mesh_obj.vertex_groups.get("hips") or mesh_obj.vertex_groups.new(name="hips")
    all_vgs = list(mesh_obj.vertex_groups)

    for v in mesh_obj.data.vertices:
        # Protege a cabeça para que o chapéu e orelhas sigam apenas o osso head
        if v.co.z >= 0.96:
            for vg in all_vgs:
                if vg != vg_head:
                    try:
                        vg.remove([v.index])
                    except RuntimeError:
                        pass
            vg_head.add([v.index], 1.0, 'REPLACE')
        # Evita que ossos das coxas puxem a barra da camisa ou as mãos na cintura
        elif v.co.z >= 0.62:
            for side in ("L", "R"):
                for part in ("thigh", "shin", "foot"):
                    vg_leg = mesh_obj.vertex_groups.get(f"{part}.{side}")
                    if vg_leg:
                        try:
                            vg_leg.remove([v.index])
                        except RuntimeError:
                            pass
            if sum(g.weight for g in v.groups) < 0.01:
                vg_chest.add([v.index], 1.0, 'REPLACE')

        if sum(g.weight for g in v.groups) < 0.001:
            vg_hips.add([v.index], 1.0, 'REPLACE')

    # Limita a no máximo 4 influências por vértice para exportação glTF limpa
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.vertex_group_limit_total(limit=4)


def create_animations(arm_obj):
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)

    def rotate_world(bone_name, rx=0.0, ry=0.0, rz=0.0):
        pb = arm_obj.pose.bones[bone_name]
        bone_rest_rot = pb.bone.matrix_local.to_3x3()
        world_rot = Euler((rx, ry, rz), 'XYZ').to_matrix()
        local_rot = bone_rest_rot.inverted() @ world_rot @ bone_rest_rot
        pb.rotation_euler = local_rot.to_euler('XYZ')

    def key_all(frame):
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
            pb.keyframe_insert(data_path="location", frame=frame)

    def push_action(name, start_frame):
        action = arm_obj.animation_data.action
        action.name = name
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, start_frame, action)
        strip.extrapolation = 'NOTHING'
        arm_obj.animation_data.action = None

    arm_obj.animation_data_create()

    # 1. Idle (respiração suave e inclinação simpática de cabeça)
    act_idle = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act_idle
    reset_pose()
    key_all(1)
    rotate_world("chest", rx=-0.03)
    rotate_world("head", rx=0.04, rz=0.04)
    key_all(25)
    reset_pose()
    key_all(50)
    push_action("Idle", 1)

    # 2. Run (corrida dinâmica de pernas, quadril, torção de tronco e balanço de cabeça)
    act_run = bpy.data.actions.new("Run")
    arm_obj.animation_data.action = act_run
    for f, phase in [(1, 0.0), (7, math.pi * 0.5), (13, math.pi), (19, math.pi * 1.5), (25, math.pi * 2.0)]:
        reset_pose()
        s = math.sin(phase)
        c = math.cos(phase)
        arm_obj.pose.bones["hips"].location = (0, 0, abs(c) * 0.05)
        rotate_world("hips", rz=s * 0.09)
        rotate_world("spine", rx=-0.16, rz=-s * 0.11)
        rotate_world("chest", rx=-0.06, rz=-s * 0.12)
        rotate_world("head", rx=0.14, rz=s * 0.08)
        rotate_world("thigh.L", rx=s * 0.60)
        rotate_world("shin.L", rx=-max(0, -s) * 0.78)
        rotate_world("foot.L", rx=-max(0, s) * 0.25)
        rotate_world("thigh.R", rx=-s * 0.60)
        rotate_world("shin.R", rx=-max(0, s) * 0.78)
        rotate_world("foot.R", rx=-max(0, -s) * 0.25)
        key_all(f)
    push_action("Run", 60)

    # 3. Jump (impulso alegre dobrando as pernas e inclinando tronco/cabeça)
    act_jump = bpy.data.actions.new("Jump")
    arm_obj.animation_data.action = act_jump
    reset_pose()
    rotate_world("spine", rx=-0.12)
    rotate_world("head", rx=0.14)
    rotate_world("thigh.L", rx=0.55)
    rotate_world("shin.L", rx=-0.85)
    rotate_world("thigh.R", rx=-0.22)
    rotate_world("shin.R", rx=-0.35)
    key_all(1)
    key_all(15)
    push_action("Jump", 100)

    # 4. Slide (deslize rápido abaixando o corpo e dobrando os joelhos)
    act_slide = bpy.data.actions.new("Slide")
    arm_obj.animation_data.action = act_slide
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.24)
    rotate_world("hips", rx=-0.45)
    rotate_world("head", rx=0.32)
    rotate_world("thigh.L", rx=0.52)
    rotate_world("shin.L", rx=-0.88)
    rotate_world("thigh.R", rx=0.15)
    rotate_world("shin.R", rx=-0.48)
    key_all(1)
    key_all(15)
    push_action("Slide", 130)

    # 5. Fall (tropeço ao colidir)
    act_fall = bpy.data.actions.new("Fall")
    arm_obj.animation_data.action = act_fall
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.34)
    rotate_world("hips", rx=-0.95)
    rotate_world("thigh.L", rx=0.35)
    rotate_world("thigh.R", rx=-0.35)
    key_all(1)
    key_all(15)
    push_action("Fall", 160)

    # 6. Celebrate (pulinhos de alegria e balanço do chapéu/cabeça no recorde!)
    act_cel = bpy.data.actions.new("Celebrate")
    arm_obj.animation_data.action = act_cel
    for f, bz, tilt in [(1, 0.0, 0.14), (10, 0.14, -0.14), (20, 0.0, 0.14)]:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, 0, bz)
        rotate_world("chest", rx=0.08, rz=tilt)
        rotate_world("head", rx=-0.08, rz=tilt)
        rotate_world("thigh.L", rx=0.25 if bz > 0 else 0.0)
        rotate_world("shin.L", rx=-0.45 if bz > 0 else 0.0)
        rotate_world("thigh.R", rx=0.25 if bz > 0 else 0.0)
        rotate_world("shin.R", rx=-0.45 if bz > 0 else 0.0)
        key_all(f)
    push_action("Celebrate", 190)

    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.scene.frame_set(1)


def main():
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=INPUT_PATH)

    mesh_obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    normalize_and_clean_mesh(mesh_obj)

    arm_obj = create_custom_armature()
    assign_weights(mesh_obj, arm_obj)
    create_animations(arm_obj)

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format='GLB',
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
        export_apply=False,
    )
    print(f"GLB oficial limpo e riggado exportado em: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
