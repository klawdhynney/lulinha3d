import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

INPUT_PATH = r"C:\IA\RUN3D\assets_pipeline\lulinha_apose_raw.glb"
OUTPUT_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"
TARGET_HEIGHT = 1.56
TARGET_DECIMATE_RATIO = 0.35
MAX_TEXTURE_SIZE = 1024


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def edge_loop_uvs(bm, uv_layer, edge):
    """Retorna as UVs reais de cada vértice da aresta a partir de faces adjacentes (sem média entre ilhas)."""
    out = {}
    for f in edge.link_faces:
        for lp in f.loops:
            if lp.vert in edge.verts and lp.vert not in out:
                out[lp.vert] = lp[uv_layer].uv.copy()
    return out


def split_right_hand_hip_contact(mesh_obj):
    """
    No raw gerado pela IA, o polegar direito (-X) toca levemente o bolso da calça
    na região z in [0.45, 0.55]. Removemos esse pequeno elo de ponte, afastamos as
    bordas em ~1.3cm e fechamos ambos os lados copiando a UV local da borda.
    """
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    uv_layer = bm.loops.layers.uv.active

    # Verifica primeiro se o braço direito (-X) realmente vaza para o quadril abaixo de z=0.71
    seed = min(bm.verts, key=lambda v: (v.co - Vector((-0.227, 0.003, 0.498))).length)
    q = [seed]
    seen = {seed.index}
    for v in q:
        for e in v.link_edges:
            nv = e.other_vert(v)
            if nv.index not in seen and nv.co.z < 0.71:
                seen.add(nv.index)
                q.append(nv)

    max_x_reached = max(bm.verts[i].co.x for i in seen)
    if max_x_reached < -0.14:
        print(f"Braço direito já separado topologicamente (max_x={max_x_reached:.3f}).")
        bm.free()
        return

    print(f"Separando leve contato polegar-direito/bolso (max_x vazado={max_x_reached:.3f})...")

    cut_x = -0.171
    bridge_faces = []
    for f in bm.faces:
        xs = [v.co.x for v in f.verts]
        if min(xs) < cut_x < max(xs):
            center = sum((v.co for v in f.verts), Vector()) / len(f.verts)
            if 0.440 <= center.z <= 0.560 and -0.085 <= center.y <= 0.040:
                bridge_faces.append(f)

    if not bridge_faces:
        bm.free()
        return

    # Captura UV exata de cada vértice nos dois lados a partir das faces que permanecerão vivas
    bridge_set = set(bridge_faces)
    vert_uv_from_kept = {}
    if uv_layer:
        for f in bm.faces:
            if f in bridge_set:
                continue
            for lp in f.loops:
                if lp.vert not in vert_uv_from_kept:
                    vert_uv_from_kept[lp.vert] = lp[uv_layer].uv.copy()
        for f in bridge_faces:
            for lp in f.loops:
                if lp.vert not in vert_uv_from_kept:
                    vert_uv_from_kept[lp.vert] = lp[uv_layer].uv.copy()

    # Registra vértices imediatamente adjacentes para empurrar e fechar cada lado
    arm_side_verts = set()
    hip_side_verts = set()
    for f in bridge_faces:
        for v in f.verts:
            if v.co.x < cut_x:
                arm_side_verts.add(v)
            else:
                hip_side_verts.add(v)

    bmesh.ops.delete(bm, geom=bridge_faces, context='FACES')
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Afasta os anéis recém-abertos para dentro de cada silhueta (evita ressalto no bolso)
    for v in arm_side_verts:
        if v.is_valid:
            v.co.x -= 0.006
    for v in hip_side_verts:
        if v.is_valid:
            v.co.x = max(v.co.x + 0.010, -0.155)

    # Fecha cada anel de borda aberto localmente copiando UV real de um loop sobrevivente
    open_edges = [
        e for e in bm.edges
        if e.is_boundary and any(
            0.435 <= v.co.z <= 0.565 and -0.200 <= v.co.x <= -0.140
            for v in e.verts
        )
    ]

    visited_edges = set()
    loops = []
    for start_e in open_edges:
        if start_e in visited_edges:
            continue
        loop_edges = []
        stack = [start_e]
        visited_edges.add(start_e)
        while stack:
            cur_e = stack.pop()
            loop_edges.append(cur_e)
            for v in cur_e.verts:
                for ne in v.link_edges:
                    if ne in open_edges and ne not in visited_edges:
                        visited_edges.add(ne)
                        stack.append(ne)
        loops.append(loop_edges)

    for loop_edges in loops:
        loop_verts = list({v for e in loop_edges for v in e.verts if v.is_valid})
        if len(loop_verts) < 3:
            continue
        center_co = sum((v.co for v in loop_verts), Vector()) / len(loop_verts)
        is_hip_loop = center_co.x > -0.172
        center_v = bm.verts.new(center_co)

        # Escolhe uma UV real válida desse próprio lado (nunca faz média entre ilhas do atlas!)
        pole_uv = next((vert_uv_from_kept[v] for v in loop_verts if v in vert_uv_from_kept), Vector((0.5, 0.5)))

        for e in loop_edges:
            v1, v2 = e.verts[0], e.verts[1]
            if v1 == v2 or not (v1.is_valid and v2.is_valid):
                continue
            try:
                nf = bm.faces.new((v1, v2, center_v))
                if uv_layer:
                    e_uvs = edge_loop_uvs(bm, uv_layer, e)
                    for lp in nf.loops:
                        if lp.vert == center_v:
                            lp[uv_layer].uv = pole_uv
                        elif lp.vert in e_uvs:
                            lp[uv_layer].uv = e_uvs[lp.vert]
                        elif lp.vert in vert_uv_from_kept:
                            lp[uv_layer].uv = vert_uv_from_kept[lp.vert]
            except ValueError:
                pass
        if is_hip_loop and center_v.is_valid:
            center_v.co.x = max(center_v.co.x, -0.154)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.update()


def fix_crotch_red_uv_specks(mesh_obj):
    """Corrige 2 micro-triângulos vermelhos vindos da textura da IA no entrepernas da calça."""
    img = bpy.data.images.get("Image_0")
    uv_layer = mesh_obj.data.uv_layers.active
    if not img or not uv_layer:
        return
    w, h = img.size[0], img.size[1]
    px = list(img.pixels)
    uvs = uv_layer.data

    # Acha UV azul típica da calça na parte frontal da coxa (z~0.30, |x|~0.10)
    denim_uv = None
    for f in mesh_obj.data.polygons:
        c = sum((mesh_obj.data.vertices[vi].co for vi in f.vertices), Vector()) / len(f.vertices)
        if 0.25 < c.z < 0.34 and 0.08 < abs(c.x) < 0.14 and c.y < -0.02:
            u = sum(uvs[li].uv[0] for li in f.loop_indices) / len(f.loop_indices)
            v = sum(uvs[li].uv[1] for li in f.loop_indices) / len(f.loop_indices)
            ix = max(0, min(w - 1, int(u * w)))
            iy = max(0, min(h - 1, int(v * h)))
            idx = (iy * w + ix) * 4
            if px[idx + 2] > px[idx] + 0.15:
                denim_uv = (u, v)
                break

    if not denim_uv:
        return

    # Corrige micro-triângulos vermelhos no entrepernas E eventual pontinho escuro/marrom no bolso direito
    fixed = 0
    pocket_fixed = 0
    for f in mesh_obj.data.polygons:
        c = sum((mesh_obj.data.vertices[vi].co for vi in f.vertices), Vector()) / len(f.vertices)
        u = sum(uvs[li].uv[0] for li in f.loop_indices) / len(f.loop_indices)
        v = sum(uvs[li].uv[1] for li in f.loop_indices) / len(f.loop_indices)
        ix = max(0, min(w - 1, int(u * w)))
        iy = max(0, min(h - 1, int(v * h)))
        idx = (iy * w + ix) * 4
        r, g, b = px[idx], px[idx + 1], px[idx + 2]

        if abs(c.x) < 0.05 and 0.32 < c.z < 0.42:
            if r > 0.45 and g < 0.25 and b < 0.25:
                for li in f.loop_indices:
                    uvs[li].uv = denim_uv
                fixed += 1
        elif -0.172 < c.x < -0.145 and 0.44 < c.z < 0.56 and -0.09 < c.y < 0.04:
            # Se a face do bolso direito pegou pixel não-azul (pele/marrom/vermelho/sombra), limpa com jeans azul
            if b < r + 0.04:
                for li in f.loop_indices:
                    uvs[li].uv = denim_uv
                pocket_fixed += 1
    if fixed or pocket_fixed:
        mesh_obj.data.update()
        print(f"UV limpa -> entrepernas={fixed}, bolso_direito={pocket_fixed}.")


def optimize_textures_for_mobile():
    """Reduz texturas 2048x2048 de forma real (desempacotando o buffer antes) para mobile leve."""
    import tempfile
    scene = bpy.context.scene
    prev_fmt = scene.render.image_settings.file_format
    prev_q = scene.render.image_settings.quality

    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        cs = img.colorspace_settings.name
        if w > MAX_TEXTURE_SIZE or h > MAX_TEXTURE_SIZE:
            # Image_1 (roughness/metallic) em 512x512 e Image_0 (albedo) em 1024x1024
            target_dim = 512 if (img.name == 'Image_1' or cs != 'sRGB') else MAX_TEXTURE_SIZE
            new_w = min(w, target_dim)
            new_h = min(h, target_dim)
            img.scale(new_w, new_h)
            is_color = (img.name == 'Image_0' or cs == 'sRGB')
            ext = "jpg" if is_color else "png"
            fmt = "JPEG" if is_color else "PNG"
            tmp_path = os.path.join(tempfile.gettempdir(), f"{img.name}_opt.{ext}")

            scene.render.image_settings.file_format = fmt
            scene.render.image_settings.quality = 88
            img.file_format = fmt
            img.filepath_raw = tmp_path
            img.save()

            if img.packed_file:
                img.unpack(method='REMOVE')
            img.filepath = tmp_path
            img.reload()
            img.colorspace_settings.name = cs
            img.pack()
            print(f"Textura otimizada para mobile: {img.name} {w}x{h} -> {new_w}x{new_h} ({fmt}, {len(img.packed_file.data)} bytes)")

    scene.render.image_settings.file_format = prev_fmt
    scene.render.image_settings.quality = prev_q


def normalize_and_clean_mesh(mesh_obj):
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Remove empties residuais (ex: "world") deixando hierarquia limpa
    for obj in list(bpy.data.objects):
        if obj != mesh_obj and obj.type == 'EMPTY':
            bpy.data.objects.remove(obj, do_unlink=True)

    # Solda vértices duplicados de UV mantendo seam/UV intactos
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

    # Garante separação limpa do braço direito em relação ao bolso
    split_right_hand_hip_contact(mesh_obj)

    # Otimização de polígonos para mobile (smartphones Android/iOS) mantendo silhueta & UVs
    mod = mesh_obj.modifiers.new("MobileDecimate", 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = TARGET_DECIMATE_RATIO
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh_obj.data.validate(verbose=False)
    fix_crotch_red_uv_specks(mesh_obj)
    print(f"Malha otimizada para mobile: {len(mesh_obj.data.vertices)} verts, {len(mesh_obj.data.polygons)} tris")


def create_apose_armature():
    """Esqueleto completo humanoide A-pose com braços e pernas livres sob medida para Lulinha."""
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

    # Tronco e cabeça
    add_bone("hips", (0.0, 0.01, 0.48), (0.0, 0.01, 0.60))
    add_bone("spine", (0.0, 0.01, 0.60), (0.0, 0.01, 0.72), "hips", True)
    add_bone("chest", (0.0, 0.01, 0.72), (0.0, 0.01, 0.86), "spine", True)
    add_bone("neck", (0.0, 0.01, 0.86), (0.0, 0.00, 0.945), "chest", True)
    add_bone("head", (0.0, 0.00, 0.945), (0.0, 0.00, 1.48), "neck", True)

    # Braço Esquerdo (+X) livre
    add_bone("upper_arm.L", (0.165, 0.018, 0.795), (0.228, 0.000, 0.630), "chest", False)
    add_bone("forearm.L", (0.228, 0.000, 0.630), (0.225, -0.040, 0.498), "upper_arm.L", True)
    add_bone("hand.L", (0.225, -0.040, 0.498), (0.218, -0.022, 0.415), "forearm.L", True)

    # Braço Direito (-X) livre
    add_bone("upper_arm.R", (-0.160, 0.045, 0.795), (-0.228, 0.032, 0.630), "chest", False)
    add_bone("forearm.R", (-0.228, 0.032, 0.630), (-0.227, 0.003, 0.498), "upper_arm.R", True)
    add_bone("hand.R", (-0.227, 0.003, 0.498), (-0.217, 0.015, 0.415), "forearm.R", True)

    # Perna Esquerda (+X)
    add_bone("thigh.L", (0.092, 0.005, 0.490), (0.138, -0.005, 0.275), "hips", False)
    add_bone("shin.L", (0.138, -0.005, 0.275), (0.153, -0.014, 0.140), "thigh.L", True)
    add_bone("foot.L", (0.153, -0.014, 0.140), (0.180, -0.190, 0.035), "shin.L", True)

    # Perna Direita (-X)
    add_bone("thigh.R", (-0.092, 0.012, 0.490), (-0.130, 0.000, 0.275), "hips", False)
    add_bone("shin.R", (-0.130, 0.000, 0.275), (-0.138, -0.035, 0.140), "thigh.R", True)
    add_bone("foot.R", (-0.138, -0.035, 0.140), (-0.182, -0.210, 0.035), "shin.R", True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def flood_island_below_z(bm, seed_co, z_limit):
    start = min(bm.verts, key=lambda v: (v.co - Vector(seed_co)).length)
    q = [start]
    seen = {start.index}
    for v in q:
        for e in v.link_edges:
            nv = e.other_vert(v)
            if nv.index not in seen and nv.co.z < z_limit:
                seen.add(nv.index)
                q.append(nv)
    return seen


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

    # Coleta ilhas topológicas pós-decimate para proteção rigorosa sem esticamento
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    arm_l_verts = flood_island_below_z(bm, (0.225, -0.040, 0.498), 0.71)
    arm_r_verts = flood_island_below_z(bm, (-0.227, 0.003, 0.498), 0.71)
    leg_l_verts = flood_island_below_z(bm, (0.138, -0.005, 0.240), 0.36)
    leg_r_verts = flood_island_below_z(bm, (-0.130, 0.000, 0.240), 0.36)
    bm.free()

    print(
        f"Ilhas isoladas -> ArmL={len(arm_l_verts)} (minX={min(mesh_obj.data.vertices[i].co.x for i in arm_l_verts):.3f}), "
        f"ArmR={len(arm_r_verts)} (maxX={max(mesh_obj.data.vertices[i].co.x for i in arm_r_verts):.3f}), "
        f"LegL={len(leg_l_verts)}, LegR={len(leg_r_verts)}"
    )

    vg_map = {vg.name: vg for vg in mesh_obj.vertex_groups}
    all_vgs = list(mesh_obj.vertex_groups)
    arm_l_bones = {"upper_arm.L", "forearm.L", "hand.L"}
    arm_r_bones = {"upper_arm.R", "forearm.R", "hand.R"}
    leg_l_bones = {"thigh.L", "shin.L", "foot.L"}
    leg_r_bones = {"thigh.R", "shin.R", "foot.R"}
    all_arm_bones = arm_l_bones | arm_r_bones
    all_leg_bones = leg_l_bones | leg_r_bones

    def strip_groups(v_idx, names):
        for nm in names:
            vg = vg_map.get(nm)
            if vg:
                try:
                    vg.remove([v_idx])
                except RuntimeError:
                    pass

    def normalize_vertex(v, fallback_name):
        total = sum(g.weight for g in v.groups)
        if total < 0.001:
            vg = vg_map.get(fallback_name)
            if vg:
                vg.add([v.index], 1.0, 'REPLACE')
            return
        inv = 1.0 / total
        entries = [(g.group, g.weight * inv) for g in v.groups]
        for g_idx, w in entries:
            mesh_obj.vertex_groups[g_idx].add([v.index], w, 'REPLACE')

    for v in mesh_obj.data.vertices:
        idx = v.index
        co = v.co

        # 1. Protege cabeça, orelhas, queixo e chapéu inteiros sob o osso head
        if co.z >= 0.945 or (co.z >= 0.915 and co.y < -0.10):
            for vg in all_vgs:
                if vg.name != "head":
                    try:
                        vg.remove([idx])
                    except RuntimeError:
                        pass
            vg_map["head"].add([idx], 1.0, 'REPLACE')
            continue

        # 2. Braço Esquerdo (+X) livre abaixo da axila
        if idx in arm_l_verts:
            keep = arm_l_bones
            strip_groups(idx, [vg.name for vg in all_vgs if vg.name not in keep])
            fb = "upper_arm.L" if co.z > 0.63 else ("forearm.L" if co.z > 0.50 else "hand.L")
            normalize_vertex(v, fb)
            continue

        # 3. Braço Direito (-X) livre abaixo da axila
        if idx in arm_r_verts:
            keep = arm_r_bones
            strip_groups(idx, [vg.name for vg in all_vgs if vg.name not in keep])
            fb = "upper_arm.R" if co.z > 0.63 else ("forearm.R" if co.z > 0.50 else "hand.R")
            normalize_vertex(v, fb)
            continue

        # 4. Qualquer vértice fora das ilhas dos braços e abaixo da axila não pertence aos braços;
        #    acima de z=0.71, protege a gola e clavícula (|x| < 0.155) contra "asas" quando os braços sobem!
        if co.z < 0.71:
            strip_groups(idx, all_arm_bones)
        else:
            ax = abs(co.x)
            if ax <= 0.155:
                strip_groups(idx, all_arm_bones)
            elif ax < 0.195:
                ramp = (ax - 0.155) / 0.040
                arm_w_sum = 0.0
                for nm in all_arm_bones:
                    vg = vg_map.get(nm)
                    if vg:
                        try:
                            cur_w = vg.weight(idx)
                        except RuntimeError:
                            cur_w = 0.0
                        if cur_w > 0.0:
                            kept = cur_w * ramp
                            arm_w_sum += (cur_w - kept)
                            vg.add([idx], kept, 'REPLACE')
                if arm_w_sum > 0.0:
                    vg_map["chest"].add([idx], arm_w_sum, 'ADD')

            if co.x >= 0.05:
                strip_groups(idx, arm_r_bones)
            elif co.x <= -0.05:
                strip_groups(idx, arm_l_bones)

        # 5. Evita pernas puxarem tronco/camisa
        if co.z >= 0.62:
            strip_groups(idx, all_leg_bones)

        # 6. Separa influências esquerda/direita nas pernas e calçados
        if idx in leg_l_verts:
            strip_groups(idx, leg_r_bones | all_arm_bones)
            fb = "foot.L" if co.z < 0.14 else "shin.L"
            normalize_vertex(v, fb)
            continue

        if idx in leg_r_verts:
            strip_groups(idx, leg_l_bones | all_arm_bones)
            fb = "foot.R" if co.z < 0.14 else "shin.R"
            normalize_vertex(v, fb)
            continue

        normalize_vertex(v, "chest" if co.z >= 0.68 else "hips")

    # Limita a 4 influências por vértice para compatibilidade glTF / WebGL mobile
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

    # 1. Idle (respiração suave, braços relaxados e cotovelos naturalmente dobrados à frente)
    #    Eixo +X verificado: torso +rx inclina frente (-Y), membro -rx vai frente (-Y) e +rx vai trás (+Y).
    act_idle = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act_idle
    reset_pose()
    rotate_world("upper_arm.L", ry=-0.07, rx=-0.04)
    rotate_world("upper_arm.R", ry=0.07, rx=-0.04)
    rotate_world("forearm.L", rx=-0.16)
    rotate_world("forearm.R", rx=-0.16)
    key_all(1)
    rotate_world("chest", rx=0.03)
    rotate_world("head", rx=-0.04, rz=0.04)
    rotate_world("upper_arm.L", ry=-0.10, rx=-0.06)
    rotate_world("upper_arm.R", ry=0.10, rx=-0.06)
    rotate_world("forearm.L", rx=-0.20)
    rotate_world("forearm.R", rx=-0.20)
    key_all(25)
    reset_pose()
    rotate_world("upper_arm.L", ry=-0.07, rx=-0.04)
    rotate_world("upper_arm.R", ry=0.07, rx=-0.04)
    rotate_world("forearm.L", rx=-0.16)
    rotate_world("forearm.R", rx=-0.16)
    key_all(50)
    push_action("Idle", 1)

    # 2. Run (corrida dinâmica com balanço oposto real de braços e pernas e cotovelos à frente!)
    act_run = bpy.data.actions.new("Run")
    arm_obj.animation_data.action = act_run
    for f, phase in [(1, 0.0), (7, math.pi * 0.5), (13, math.pi), (19, math.pi * 1.5), (25, math.pi * 2.0)]:
        reset_pose()
        s = math.sin(phase)
        c = math.cos(phase)
        arm_obj.pose.bones["hips"].location = (0, 0, abs(c) * 0.055)
        rotate_world("hips", rz=s * 0.10)
        rotate_world("spine", rx=0.15, rz=-s * 0.10)
        rotate_world("chest", rx=0.07, rz=-s * 0.14)
        rotate_world("head", rx=-0.16, rz=s * 0.08)

        # Pernas (-rx = frente, joelho +rx = dobra anatomicamente para trás)
        rotate_world("thigh.L", rx=-s * 0.62)
        rotate_world("shin.L", rx=0.18 + max(0.0, -s) * 0.85)
        rotate_world("foot.L", rx=max(0.0, s) * 0.22 - max(0.0, -s) * 0.25)

        rotate_world("thigh.R", rx=s * 0.62)
        rotate_world("shin.R", rx=0.18 + max(0.0, s) * 0.85)
        rotate_world("foot.R", rx=max(0.0, -s) * 0.22 - max(0.0, s) * 0.25)

        # Braços em oposição às pernas, abertos ~9° e antebraços sempre dobrados à frente (-rx)
        rotate_world("upper_arm.L", rx=s * 0.56 - 0.08, ry=-0.16)
        rotate_world("forearm.L", rx=-0.92 - max(0.0, -s) * 0.28)
        rotate_world("upper_arm.R", rx=-s * 0.56 - 0.08, ry=0.16)
        rotate_world("forearm.R", rx=-0.92 - max(0.0, s) * 0.28)
        key_all(f)
    push_action("Run", 60)

    # 3. Jump (salto alegre com joelho alto à frente, braços erguidos e abertos)
    act_jump = bpy.data.actions.new("Jump")
    arm_obj.animation_data.action = act_jump
    reset_pose()
    rotate_world("spine", rx=0.10)
    rotate_world("head", rx=-0.10)
    rotate_world("thigh.L", rx=-0.65)
    rotate_world("shin.L", rx=0.95)
    rotate_world("thigh.R", rx=0.22)
    rotate_world("shin.R", rx=0.45)
    rotate_world("upper_arm.L", rx=-0.42, ry=-0.65)
    rotate_world("forearm.L", rx=-0.65)
    rotate_world("upper_arm.R", rx=0.18, ry=0.65)
    rotate_world("forearm.R", rx=-0.55)
    key_all(1)
    key_all(15)
    push_action("Jump", 100)

    # 4. Slide (deslize/agachamento rápido baixo com joelhos dobrados e braços atrás para equilíbrio)
    act_slide = bpy.data.actions.new("Slide")
    arm_obj.animation_data.action = act_slide
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.25)
    rotate_world("hips", rx=0.35)
    rotate_world("chest", rx=0.20)
    rotate_world("head", rx=-0.38)
    rotate_world("thigh.L", rx=-0.78)
    rotate_world("shin.L", rx=1.15)
    rotate_world("thigh.R", rx=-0.22)
    rotate_world("shin.R", rx=0.82)
    rotate_world("upper_arm.L", rx=0.52, ry=-0.30)
    rotate_world("forearm.L", rx=-0.55)
    rotate_world("upper_arm.R", rx=0.40, ry=0.30)
    rotate_world("forearm.R", rx=-0.55)
    key_all(1)
    key_all(15)
    push_action("Slide", 130)

    # 5. Fall (tropeço ao colidir)
    act_fall = bpy.data.actions.new("Fall")
    arm_obj.animation_data.action = act_fall
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.32)
    rotate_world("hips", rx=0.88)
    rotate_world("head", rx=-0.22)
    rotate_world("thigh.L", rx=-0.35)
    rotate_world("thigh.R", rx=0.35)
    rotate_world("upper_arm.L", rx=-0.45, ry=-0.65)
    rotate_world("forearm.L", rx=-0.40)
    rotate_world("upper_arm.R", rx=-0.45, ry=0.65)
    rotate_world("forearm.R", rx=-0.40)
    key_all(1)
    key_all(15)
    push_action("Fall", 160)

    # 6. Celebrate (comemoração com braços em V alto sem levantar a gola da camisa!)
    act_cel = bpy.data.actions.new("Celebrate")
    arm_obj.animation_data.action = act_cel
    for f, bz, tilt, lift in [(1, 0.0, 0.08, 1.70), (10, 0.14, -0.08, 1.90), (20, 0.0, 0.08, 1.70)]:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, 0, bz)
        rotate_world("chest", rx=-0.06, rz=tilt)
        rotate_world("head", rx=0.06, rz=tilt)
        rotate_world("thigh.L", rx=-0.28 if bz > 0 else 0.0)
        rotate_world("shin.L", rx=0.52 if bz > 0 else 0.0)
        rotate_world("thigh.R", rx=-0.28 if bz > 0 else 0.0)
        rotate_world("shin.R", rx=0.52 if bz > 0 else 0.0)
        rotate_world("upper_arm.L", rx=-0.18, ry=-lift)
        rotate_world("forearm.L", rx=-0.30)
        rotate_world("upper_arm.R", rx=-0.18, ry=lift)
        rotate_world("forearm.R", rx=-0.30)
        key_all(f)
    push_action("Celebrate", 190)

    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.scene.frame_set(1)


def main():
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=INPUT_PATH)

    mesh_obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    mesh_obj.name = "LulinhaMesh"
    mesh_obj.data.name = "LulinhaMeshData"

    normalize_and_clean_mesh(mesh_obj)
    optimize_textures_for_mobile()

    arm_obj = create_apose_armature()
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
    print(f"GLB A-pose mobile-ready e riggado exportado em: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
