import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def apply_xform(obj, scale=False, rotation=False, location=False):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=location, rotation=rotation, scale=scale)


def create_straw_image():
    size = 256
    img = bpy.data.images.new("StrawTexture", width=size, height=size)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            weave = ((x // 8) + (y // 5)) % 2
            seam = (y % 5 == 0) or (x % 16 == 0)
            base = 0.96 if weave == 0 else 0.91
            if seam:
                base -= 0.08
            idx = (y * size + x) * 4
            pixels[idx] = base
            pixels[idx + 1] = base * 0.96
            pixels[idx + 2] = base * 0.87
            pixels[idx + 3] = 1.0
    img.pixels = pixels
    img.pack()
    return img


def create_denim_image():
    size = 256
    img = bpy.data.images.new("DenimTexture", width=size, height=size)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            twill = ((x + y) % 5 < 2)
            noise = (((x * 17) ^ (y * 11)) % 13) * 0.003
            r = (0.04 if twill else 0.07) + noise
            g = (0.22 if twill else 0.31) + noise
            b = (0.64 if twill else 0.79) + noise
            idx = (y * size + x) * 4
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = 1.0
    img.pixels = pixels
    img.pack()
    return img


def make_pbr_material(name, color, roughness=0.65, image=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness

    if image is not None:
        tex_node = nodes.new("ShaderNodeTexImage")
        tex_node.image = image
        links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    return mat


def add_subsurf_and_smooth(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type='SUBSURF')
    mod.levels = levels
    mod.render_levels = levels
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_uv_projection(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')


def join_objects(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    return joined


def create_loft_mesh(name, rings, close_top=False, close_bottom=False, segs=24):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    ring_verts = []
    for z, rx, ry, ox, oy in rings:
        verts = []
        for i in range(segs):
            a = (i / segs) * 2 * math.pi
            v = bm.verts.new((ox + math.cos(a) * rx, oy + math.sin(a) * ry, z))
            verts.append(v)
        ring_verts.append(verts)

    for r in range(len(ring_verts) - 1):
        r1 = ring_verts[r]
        r2 = ring_verts[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r1[i], r1[ni], r2[ni], r2[i]))

    if close_bottom:
        bm.faces.new(list(reversed(ring_verts[0])))
    if close_top:
        bm.faces.new(ring_verts[-1])

    bm.to_mesh(mesh)
    bm.free()
    return obj


def create_head_and_face(mats):
    # Cabeça infantil (proporção compacta e fofa: z=1.20)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.220, location=(0, 0, 1.20))
    head = bpy.context.active_object
    head.name = "LulinhaHead"

    for v in head.data.vertices:
        co = v.co
        if co.z < 0.0 and co.y < 0.0:
            co.x *= 1.07
            co.y *= 1.04
        if co.z < -0.13:
            co.z = -0.13 + (co.z + 0.13) * 0.55

        for sx in (-1, 1):
            d_eye = math.hypot(co.x - sx * 0.080, co.z - 0.015)
            if co.y < -0.12 and d_eye < 0.064:
                co.y += (1.0 - d_eye / 0.064) * 0.025

        # Recuo suave na região do sorriso (em formato de sorriso em U)
        if co.y < -0.14 and -0.072 < co.x < 0.072 and -0.142 < co.z < -0.078:
            smile_arc = (co.x ** 2) * 2.5
            dx = co.x / 0.072
            dz = (co.z + 0.112 - smile_arc) / 0.028
            d = math.hypot(dx, dz)
            if d < 1.0:
                co.y += (1.0 - d) * 0.036

    head.scale = (1.02, 0.96, 1.00)
    apply_xform(head, scale=True)
    add_subsurf_and_smooth(head, levels=1)

    head.shape_key_add(name="Basis")
    sk_smile = head.shape_key_add(name="SmileBig")
    sk_surprise = head.shape_key_add(name="Surprise")
    for idx, v in enumerate(head.data.vertices):
        co = v.co
        if co.y < -0.11 and -0.09 < co.x < 0.09 and -0.15 < co.z < -0.06:
            sk_smile.data[idx].co = co + Vector((0, -0.008, 0.014))
            sk_surprise.data[idx].co = co + Vector((0, 0.014, -0.022))

    head.data.materials.append(mats["skin"])

    # Pescoço curto e natural
    neck = create_loft_mesh(
        "LulinhaNeck",
        [(0.94, 0.068, 0.062, 0, 0), (0.99, 0.058, 0.054, 0, 0), (1.05, 0.068, 0.062, 0, 0)],
        segs=16,
    )
    add_subsurf_and_smooth(neck, levels=1)
    neck.data.materials.append(mats["skin"])

    # Orelhas moldadas bem visíveis nas laterais
    ears = []
    for side, sx in [("L", 1), ("R", -1)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.058, location=(sx * 0.224, 0.015, 1.185))
        ear = bpy.context.active_object
        ear.name = f"Ear_{side}"
        ear.scale = (0.48, 0.80, 1.02)
        ear.rotation_euler = (0, 0, sx * -0.18)
        apply_xform(ear, scale=True, rotation=True)
        add_subsurf_and_smooth(ear, levels=1)
        ear.data.materials.append(mats["skin"])
        ears.append(ear)

    # Bochechas rosadas suaves e sardas sutis
    cheeks = []
    for side, sx in [("L", 1), ("R", -1)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.030, location=(sx * 0.115, -0.178, 1.142))
        cheek = bpy.context.active_object
        cheek.name = f"Cheek_{side}"
        cheek.scale = (1.10, 0.15, 0.60)
        apply_xform(cheek, scale=True)
        add_subsurf_and_smooth(cheek, levels=1)
        cheek.data.materials.append(mats["cheek"])
        cheeks.append(cheek)

        for f_idx, (fx, fz) in enumerate([(-0.015, 0.014), (0.010, 0.018), (0.024, 0.008)]):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=0.0040, location=(sx * 0.110 + fx, -0.193, 1.142 + fz))
            fr = bpy.context.active_object
            fr.name = f"Freckle_{side}_{f_idx}"
            fr.data.materials.append(mats["freckle"])
            cheeks.append(fr)

    # Nariz arredondado
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.032, location=(0, -0.220, 1.165))
    nose = bpy.context.active_object
    nose.name = "Nose"
    nose.scale = (1.10, 0.90, 0.82)
    apply_xform(nose, scale=True)
    add_subsurf_and_smooth(nose, levels=1)
    nose.data.materials.append(mats["skin"])

    # Sorriso aberto alegre em arco (cavidade recuada + dentes superiores visíveis)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.050, location=(0, -0.184, 1.092))
    mouth_bg = bpy.context.active_object
    mouth_bg.name = "MouthInterior"
    mouth_bg.scale = (1.35, 0.25, 0.52)
    apply_xform(mouth_bg, scale=True)
    for v in mouth_bg.data.vertices:
        v.co.z += (v.co.x ** 2) * 3.8
    add_subsurf_and_smooth(mouth_bg, levels=1)
    mouth_bg.data.materials.append(mats["mouth_bg"])

    bpy.ops.mesh.primitive_cube_add(size=0.044, location=(0, -0.193, 1.105))
    teeth = bpy.context.active_object
    teeth.name = "Teeth"
    teeth.scale = (2.10, 0.20, 0.20)
    apply_xform(teeth, scale=True)
    for v in teeth.data.vertices:
        v.co.z += (v.co.x ** 2) * 3.8
    add_subsurf_and_smooth(teeth, levels=2)
    teeth.data.materials.append(mats["teeth"])

    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.016, location=(0, -0.182, 1.080))
    tongue = bpy.context.active_object
    tongue.name = "Tongue"
    tongue.scale = (1.15, 0.22, 0.28)
    apply_xform(tongue, scale=True)
    add_subsurf_and_smooth(tongue, levels=1)
    tongue.data.materials.append(mats["tongue"])

    # Olhos cartoon com contorno escuro, íris, pupila, brilho e sobrancelhas
    eye_parts = []
    for side, sx in [("L", 1), ("R", -1)]:
        ex = sx * 0.080
        ey = -0.192
        ez = 1.215

        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.056, location=(ex, ey, ez))
        sclera = bpy.context.active_object
        sclera.name = f"EyeSclera_{side}"
        sclera.scale = (0.94, 0.56, 1.10)
        apply_xform(sclera, scale=True)
        add_subsurf_and_smooth(sclera, levels=1)
        sclera.data.materials.append(mats["eye_white"])
        eye_parts.append(sclera)

        bpy.ops.mesh.primitive_torus_add(major_radius=0.048, minor_radius=0.008, major_segments=20, minor_segments=8, location=(ex, ey - 0.012, ez + 0.012))
        lash = bpy.context.active_object
        lash.name = f"EyeLash_{side}"
        lash.rotation_euler = (math.pi / 2, 0, 0)
        lash.scale = (1.05, 0.95, 0.9)
        apply_xform(lash, scale=True, rotation=True)
        add_subsurf_and_smooth(lash, levels=1)
        lash.data.materials.append(mats["pupil"])
        eye_parts.append(lash)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=10, radius=0.038, location=(ex, ey - 0.019, ez))
        iris = bpy.context.active_object
        iris.name = f"EyeIris_{side}"
        iris.scale = (0.95, 0.48, 1.08)
        apply_xform(iris, scale=True)
        add_subsurf_and_smooth(iris, levels=1)
        iris.data.materials.append(mats["iris"])
        eye_parts.append(iris)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.021, location=(ex, ey - 0.029, ez))
        pupil = bpy.context.active_object
        pupil.name = f"EyePupil_{side}"
        pupil.scale = (0.95, 0.44, 1.05)
        apply_xform(pupil, scale=True)
        add_subsurf_and_smooth(pupil, levels=1)
        pupil.data.materials.append(mats["pupil"])
        eye_parts.append(pupil)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.009, location=(ex + 0.014, ey - 0.036, ez + 0.015))
        spark = bpy.context.active_object
        spark.name = f"EyeSparkle_{side}"
        spark.data.materials.append(mats["eye_white"])
        eye_parts.append(spark)

        bpy.ops.mesh.primitive_cube_add(size=0.034, location=(ex, ey - 0.016, ez + 0.076))
        brow = bpy.context.active_object
        brow.name = f"Brow_{side}"
        brow.scale = (2.5, 0.52, 0.46)
        brow.rotation_euler = (0, sx * -0.15, 0)
        apply_xform(brow, scale=True, rotation=True)
        add_subsurf_and_smooth(brow, levels=2)
        brow.data.materials.append(mats["hair"])
        eye_parts.append(brow)

    # Cabelo castanho escuro cobrindo topo e nuca em curva suave até a altura das orelhas
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=0.226, location=(0, 0.018, 1.235))
    hair_base = bpy.context.active_object
    hair_base.name = "HairBase"
    for v in hair_base.data.vertices:
        if v.co.y < 0.0:
            t = min(1.0, (-v.co.y) / 0.16)
            v.co.z = max(v.co.z, -0.02 + 0.11 * t)
            v.co.y *= (1.0 - 0.55 * t)
        else:
            v.co.z = max(v.co.z, -0.11 + 0.06 * (1.0 - min(1.0, v.co.y / 0.18)))
    add_subsurf_and_smooth(hair_base, levels=1)
    hair_base.data.materials.append(mats["hair"])

    hair_locks = [hair_base]
    lock_specs = [
        ((-0.09, -0.150, 1.328), (1.35, 0.68, 0.60), (0.2, 0.25, 0.3)),
        ((0.02, -0.160, 1.338), (1.40, 0.70, 0.58), (0.18, -0.15, -0.2)),
        ((0.12, -0.140, 1.315), (1.15, 0.64, 0.60), (0.2, -0.35, -0.35)),
        ((-0.190, -0.015, 1.240), (0.42, 0.72, 0.95), (0.0, 0.0, 0.14)),
        ((0.190, -0.015, 1.240), (0.42, 0.72, 0.95), (0.0, 0.0, -0.14)),
    ]
    for i, (loc, sc, rot) in enumerate(lock_specs):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.058, location=loc)
        lock = bpy.context.active_object
        lock.name = f"HairLock_{i}"
        lock.scale = sc
        lock.rotation_euler = rot
        apply_xform(lock, scale=True, rotation=True)
        add_subsurf_and_smooth(lock, levels=1)
        lock.data.materials.append(mats["hair"])
        hair_locks.append(lock)

    # Chapéu branco de palha
    hat_crown = create_loft_mesh(
        "HatCrown",
        [
            (1.35, 0.205, 0.215, 0, 0.02),
            (1.41, 0.200, 0.210, 0, 0.02),
            (1.49, 0.180, 0.190, 0, 0.02),
            (1.55, 0.148, 0.158, 0, 0.02),
            (1.57, 0.075, 0.080, 0, 0.02),
        ],
        close_top=True,
        segs=28,
    )
    add_subsurf_and_smooth(hat_crown, levels=1)
    add_uv_projection(hat_crown)
    hat_crown.data.materials.append(mats["hat"])

    hat_brim = create_loft_mesh(
        "HatBrim",
        [
            (1.35, 0.195, 0.205, 0, 0.02),
            (1.344, 0.275, 0.285, 0, 0.02),
            (1.352, 0.365, 0.375, 0, 0.02),
            (1.362, 0.376, 0.386, 0, 0.02),
            (1.368, 0.365, 0.375, 0, 0.02),
            (1.362, 0.205, 0.215, 0, 0.02),
        ],
        segs=32,
    )
    add_subsurf_and_smooth(hat_brim, levels=1)
    add_uv_projection(hat_brim)
    hat_brim.data.materials.append(mats["hat"])

    hat_band = create_loft_mesh(
        "HatBand",
        [
            (1.355, 0.207, 0.217, 0, 0.02),
            (1.395, 0.203, 0.213, 0, 0.02),
        ],
        segs=28,
    )
    add_subsurf_and_smooth(hat_band, levels=1)
    hat_band.data.materials.append(mats["hat_band"])

    hat_pivot = Vector((0, 0.02, 1.35))
    hat_rot = Matrix.Rotation(0.14, 3, 'X')
    for hp in (hat_crown, hat_brim, hat_band):
        for v in hp.data.vertices:
            v.co = hat_pivot + hat_rot @ (v.co - hat_pivot)

    head_accessories = [neck, nose, mouth_bg, teeth, tongue, hat_brim, hat_crown, hat_band] + ears + cheeks + eye_parts + hair_locks
    return head, head_accessories


def create_torso_and_clothes(mats):
    # Camisa vermelha infantil (tronco mais curto, barra suavemente aberta, ombros anatômicos)
    shirt = create_loft_mesh(
        "LulinhaShirt",
        [
            (0.565, 0.172, 0.132, 0, 0),  # Barra da camisa
            (0.610, 0.160, 0.124, 0, 0),  # Cintura
            (0.750, 0.158, 0.122, 0, 0),  # Peito
            (0.895, 0.165, 0.118, 0, 0),  # Ombros
            (0.965, 0.092, 0.082, 0, 0),  # Gola
        ],
        close_top=True,
        close_bottom=True,
        segs=24,
    )
    add_subsurf_and_smooth(shirt, levels=1)
    shirt.data.materials.append(mats["shirt"])

    bpy.ops.mesh.primitive_torus_add(major_radius=0.078, minor_radius=0.015, major_segments=20, minor_segments=10, location=(0, 0.0, 0.965))
    collar = bpy.context.active_object
    collar.name = "ShirtCollar"
    add_subsurf_and_smooth(collar, levels=1)
    collar.data.materials.append(mats["shirt_trim"])

    # Calça jeans azul
    pelvis = create_loft_mesh(
        "PantsPelvis",
        [
            (0.47, 0.158, 0.122, 0, 0),
            (0.53, 0.164, 0.126, 0, 0),
            (0.58, 0.162, 0.124, 0, 0),
        ],
        close_top=True,
        close_bottom=True,
        segs=22,
    )
    add_subsurf_and_smooth(pelvis, levels=1)
    add_uv_projection(pelvis)
    pelvis.data.materials.append(mats["pants"])

    legs_and_shoes = []
    for side, sx in [("L", 1), ("R", -1)]:
        lx = sx * 0.082
        leg = create_loft_mesh(
            f"PantsLeg_{side}",
            [
                (0.18, 0.066, 0.066, lx, 0),
                (0.28, 0.070, 0.070, lx, 0),
                (0.42, 0.075, 0.075, lx, 0),
                (0.53, 0.080, 0.082, lx * 0.92, 0),
            ],
            close_top=True,
            close_bottom=True,
            segs=18,
        )
        add_subsurf_and_smooth(leg, levels=1)
        add_uv_projection(leg)
        leg.data.materials.append(mats["pants"])

        cuff = create_loft_mesh(
            f"PantsCuff_{side}",
            [
                (0.160, 0.072, 0.072, lx, 0),
                (0.182, 0.075, 0.075, lx, 0),
                (0.205, 0.072, 0.072, lx, 0),
            ],
            close_top=True,
            close_bottom=True,
            segs=18,
        )
        add_subsurf_and_smooth(cuff, levels=1)
        cuff.data.materials.append(mats["pants_cuff"])

        # Bolso traseiro quadrado tradicional com cantos chanfrados (sem deformar em círculo)
        bpy.ops.mesh.primitive_cube_add(size=0.066, location=(sx * 0.072, 0.116, 0.515))
        pocket = bpy.context.active_object
        pocket.name = f"PantsPocket_{side}"
        pocket.scale = (0.95, 0.08, 1.05)
        apply_xform(pocket, scale=True)
        bev = pocket.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = 0.004
        bev.segments = 2
        bpy.ops.object.modifier_apply(modifier=bev.name)
        pocket.data.materials.append(mats["pants_cuff"])

        ankle = create_loft_mesh(
            f"Ankle_{side}",
            [(0.08, 0.042, 0.042, lx, 0), (0.17, 0.045, 0.045, lx, 0)],
            segs=12,
        )
        ankle.data.materials.append(mats["skin"])

        shoe_upper = create_loft_mesh(
            f"ShoeUpper_{side}",
            [
                (0.028, 0.066, 0.108, lx, -0.042),
                (0.068, 0.062, 0.100, lx, -0.038),
                (0.098, 0.050, 0.068, lx, -0.012),
            ],
            close_top=True,
            close_bottom=True,
            segs=18,
        )
        add_subsurf_and_smooth(shoe_upper, levels=1)
        shoe_upper.data.materials.append(mats["shoe"])

        sole = create_loft_mesh(
            f"ShoeSole_{side}",
            [
                (0.002, 0.070, 0.114, lx, -0.042),
                (0.030, 0.070, 0.114, lx, -0.042),
            ],
            close_top=True,
            close_bottom=True,
            segs=18,
        )
        add_subsurf_and_smooth(sole, levels=1)
        sole.data.materials.append(mats["sole"])

        laces = []
        for idx, (ly, lz) in enumerate([(-0.042, 0.098), (-0.068, 0.090), (-0.092, 0.080)]):
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.008, depth=0.072, location=(lx, ly, lz))
            lace = bpy.context.active_object
            lace.name = f"ShoeLace_{side}_{idx}"
            lace.rotation_euler = (0, math.pi / 2, 0)
            apply_xform(lace, rotation=True)
            add_subsurf_and_smooth(lace, levels=1)
            lace.data.materials.append(mats["shoe"])
            laces.append(lace)

        legs_and_shoes.append((side, [leg, cuff, pocket, ankle, shoe_upper, sole] + laces))

    # Braços e mãos contínuas ao lado do corpo
    arms_and_hands = []
    for side, sx in [("L", 1), ("R", -1)]:
        # Manga curta saindo de dentro do ombro da camisa sem degrau
        sleeve = create_loft_mesh(
            f"Sleeve_{side}",
            [
                (0.925, 0.054, 0.054, sx * 0.130, 0),
                (0.885, 0.058, 0.058, sx * 0.175, 0),
                (0.835, 0.060, 0.060, sx * 0.212, 0),
            ],
            close_top=True,
            close_bottom=True,
            segs=16,
        )
        add_subsurf_and_smooth(sleeve, levels=1)
        sleeve.data.materials.append(mats["shirt"])

        # Braço + antebraço contínuo entrando suavemente na mão (sem estreitamento de pulso!)
        arm = create_loft_mesh(
            f"Arm_{side}",
            [
                (0.576, 0.036, 0.036, sx * 0.254, 0),
                (0.640, 0.038, 0.038, sx * 0.246, 0),
                (0.750, 0.042, 0.042, sx * 0.228, 0),
                (0.880, 0.046, 0.046, sx * 0.200, 0),
            ],
            close_top=True,
            close_bottom=False,
            segs=14,
        )
        add_subsurf_and_smooth(arm, levels=1)
        arm.data.materials.append(mats["skin"])

        # Mão infantil cartoon proporcional
        bpy.ops.mesh.primitive_cube_add(size=0.070, location=(sx * 0.254, 0, 0.574))
        palm = bpy.context.active_object
        palm.scale = (0.64, 0.94, 1.06)
        apply_xform(palm, scale=True)

        hand_parts = [palm]
        for f_idx, fy in enumerate([-0.022, -0.007, 0.007, 0.022]):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.011, depth=0.052, location=(sx * 0.254, fy, 0.542))
            hand_parts.append(bpy.context.active_object)

        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.0115, depth=0.045, location=(sx * 0.232, -0.028, 0.568))
        thumb = bpy.context.active_object
        thumb.rotation_euler = (0, sx * 0.35, 0)
        apply_xform(thumb, rotation=True)
        hand_parts.append(thumb)

        hand_unified = join_objects(hand_parts, f"Hand_{side}")
        add_subsurf_and_smooth(hand_unified, levels=1)
        hand_unified.data.materials.append(mats["skin"])

        arms_and_hands.append((side, sleeve, arm, [hand_unified]))

    return shirt, collar, pelvis, legs_and_shoes, arms_and_hands


def create_armature():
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

    add_bone("hips", (0, 0, 0.50), (0, 0, 0.62))
    add_bone("spine", (0, 0, 0.62), (0, 0, 0.80), "hips", True)
    add_bone("chest", (0, 0, 0.80), (0, 0, 0.96), "spine", True)
    add_bone("neck", (0, 0, 0.96), (0, 0, 1.06), "chest", True)
    add_bone("head", (0, 0, 1.06), (0, 0, 1.44), "neck", True)

    for side, sx in [("L", 1), ("R", -1)]:
        add_bone(f"upper_arm.{side}", (sx * 0.17, 0, 0.90), (sx * 0.228, 0, 0.75), "chest", False)
        add_bone(f"forearm.{side}", (sx * 0.228, 0, 0.75), (sx * 0.254, 0, 0.59), f"upper_arm.{side}", True)
        add_bone(f"hand.{side}", (sx * 0.254, 0, 0.59), (sx * 0.254, 0, 0.52), f"forearm.{side}", True)

        add_bone(f"thigh.{side}", (sx * 0.082, 0, 0.50), (sx * 0.082, 0, 0.31), "hips", False)
        add_bone(f"shin.{side}", (sx * 0.082, 0, 0.31), (sx * 0.082, 0, 0.10), f"thigh.{side}", True)
        add_bone(f"foot.{side}", (sx * 0.082, 0, 0.10), (sx * 0.082, -0.14, 0.03), f"shin.{side}", True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def assign_rigid_weight(obj, arm_obj, bone_name):
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add(range(len(obj.data.vertices)), 1.0, 'REPLACE')
    mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    obj.parent = arm_obj


def assign_limb_weights(obj, arm_obj, upper_bone, lower_bone, split_z, band=0.04):
    vg_up = obj.vertex_groups.new(name=upper_bone)
    vg_lo = obj.vertex_groups.new(name=lower_bone)
    world_mat = obj.matrix_world
    for idx, v in enumerate(obj.data.vertices):
        z = (world_mat @ v.co).z
        if z >= split_z + band:
            vg_up.add([idx], 1.0, 'REPLACE')
        elif z <= split_z - band:
            vg_lo.add([idx], 1.0, 'REPLACE')
        else:
            t = (z - (split_z - band)) / (2 * band)
            vg_up.add([idx], t, 'REPLACE')
            vg_lo.add([idx], 1.0 - t, 'REPLACE')
    mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    obj.parent = arm_obj


def assign_sleeve_weights(obj, arm_obj, arm_bone, sx):
    vg_chest = obj.vertex_groups.new(name="chest")
    vg_arm = obj.vertex_groups.new(name=arm_bone)
    world_mat = obj.matrix_world
    for idx, v in enumerate(obj.data.vertices):
        x = abs((world_mat @ v.co).x)
        # Perto do ombro acompanha chest+upper_arm suavemente; na ponta acompanha 100% upper_arm
        t = min(1.0, max(0.0, (x - 0.14) / 0.05))
        if t < 1.0:
            vg_chest.add([idx], 1.0 - t, 'REPLACE')
        if t > 0.0:
            vg_arm.add([idx], t, 'REPLACE')
    mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    obj.parent = arm_obj


def assign_torso_smooth_weights(obj, arm_obj):
    vg_hips = obj.vertex_groups.new(name="hips")
    vg_spine = obj.vertex_groups.new(name="spine")
    vg_chest = obj.vertex_groups.new(name="chest")

    world_mat = obj.matrix_world
    for idx, v in enumerate(obj.data.vertices):
        z = (world_mat @ v.co).z
        if z <= 0.58:
            vg_hips.add([idx], 1.0, 'REPLACE')
        elif z < 0.68:
            t = (z - 0.58) / 0.10
            vg_hips.add([idx], 1.0 - t, 'REPLACE')
            vg_spine.add([idx], t, 'REPLACE')
        elif z < 0.80:
            vg_spine.add([idx], 1.0, 'REPLACE')
        elif z < 0.90:
            t = (z - 0.80) / 0.10
            vg_spine.add([idx], 1.0 - t, 'REPLACE')
            vg_chest.add([idx], t, 'REPLACE')
        else:
            vg_chest.add([idx], 1.0, 'REPLACE')

    mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    obj.parent = arm_obj


def create_animations(arm_obj):
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)

    def rotate_world(bone_name, rx=0.0, ry=0.0, rz=0.0):
        """Aplica rotação definida em eixos do mundo (X=frente/trás, Y=abrir/fechar lateral, Z=torção)."""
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

    # 1. Idle (frames 1..40)
    act_idle = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act_idle
    reset_pose()
    key_all(1)
    rotate_world("chest", rx=-0.03)
    key_all(20)
    reset_pose()
    key_all(40)
    push_action("Idle", 1)

    # 2. Run (frames 50..74)
    act_run = bpy.data.actions.new("Run")
    arm_obj.animation_data.action = act_run
    for f, phase in [(1, 0.0), (7, math.pi * 0.5), (13, math.pi), (19, math.pi * 1.5), (25, math.pi * 2.0)]:
        reset_pose()
        s = math.sin(phase)
        c = math.cos(phase)
        arm_obj.pose.bones["hips"].location = (0, 0, abs(c) * 0.035)
        rotate_world("spine", rx=-0.12)
        rotate_world("head", rx=0.06, rz=s * 0.04)
        # No Blender (-Y = frente): rotacionar em +X leva a perna/braço para -Y (FRENTE)
        rotate_world("thigh.L", rx=s * 0.62)
        rotate_world("shin.L", rx=-max(0, -s) * 0.72)
        rotate_world("thigh.R", rx=-s * 0.62)
        rotate_world("shin.R", rx=-max(0, s) * 0.72)
        rotate_world("upper_arm.L", rx=-s * 0.55, ry=-0.12)
        rotate_world("forearm.L", rx=0.65)
        rotate_world("upper_arm.R", rx=s * 0.55, ry=0.12)
        rotate_world("forearm.R", rx=0.65)
        key_all(f)
    push_action("Run", 50)

    # 3. Jump (frames 90..105)
    act_jump = bpy.data.actions.new("Jump")
    arm_obj.animation_data.action = act_jump
    reset_pose()
    rotate_world("thigh.L", rx=0.55)
    rotate_world("shin.L", rx=-0.75)
    rotate_world("thigh.R", rx=-0.25)
    rotate_world("upper_arm.L", rx=0.35, ry=-1.15)
    rotate_world("upper_arm.R", rx=0.35, ry=1.15)
    key_all(1)
    key_all(15)
    push_action("Jump", 90)

    # 4. Slide (frames 120..135)
    act_slide = bpy.data.actions.new("Slide")
    arm_obj.animation_data.action = act_slide
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.22)
    rotate_world("hips", rx=-0.55)
    rotate_world("thigh.L", rx=0.45)
    rotate_world("shin.L", rx=-0.85)
    rotate_world("upper_arm.L", rx=-0.25, ry=-0.55)
    rotate_world("upper_arm.R", rx=-0.25, ry=0.55)
    key_all(1)
    key_all(15)
    push_action("Slide", 120)

    # 5. Fall (frames 150..165)
    act_fall = bpy.data.actions.new("Fall")
    arm_obj.animation_data.action = act_fall
    reset_pose()
    arm_obj.pose.bones["hips"].location = (0, 0, -0.32)
    rotate_world("hips", rx=-1.05)
    rotate_world("upper_arm.L", rx=0.35, ry=-0.9)
    rotate_world("upper_arm.R", rx=0.35, ry=0.9)
    key_all(1)
    key_all(15)
    push_action("Fall", 150)

    # 6. Celebrate (frames 180..200 — braços abertos para fora e para cima em V!)
    act_cel = bpy.data.actions.new("Celebrate")
    arm_obj.animation_data.action = act_cel
    for f, bz, tilt in [(1, 0.0, 0.10), (10, 0.10, -0.10), (20, 0.0, 0.10)]:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, 0, bz)
        rotate_world("upper_arm.L", rx=0.20, ry=-2.35)
        rotate_world("upper_arm.R", rx=0.20, ry=2.35)
        rotate_world("head", rx=0.06, rz=tilt)
        key_all(f)
    push_action("Celebrate", 180)

    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.scene.frame_set(1)


def main():
    clear_scene()
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)

    straw_img = create_straw_image()
    denim_img = create_denim_image()

    mats = {
        "skin": make_pbr_material("Skin", (0.82, 0.51, 0.34), roughness=0.58),
        "cheek": make_pbr_material("Cheek", (0.88, 0.42, 0.35), roughness=0.65),
        "freckle": make_pbr_material("Freckle", (0.55, 0.28, 0.18), roughness=0.68),
        "hair": make_pbr_material("Hair", (0.11, 0.06, 0.03), roughness=0.52),
        "hat": make_pbr_material("StrawHat", (1, 1, 1), roughness=0.82, image=straw_img),
        "hat_band": make_pbr_material("HatBand", (0.80, 0.06, 0.06), roughness=0.65),
        "shirt": make_pbr_material("Shirt", (0.82, 0.06, 0.06), roughness=0.72),
        "shirt_trim": make_pbr_material("ShirtTrim", (0.72, 0.07, 0.07), roughness=0.75),
        "pants": make_pbr_material("DenimPants", (1, 1, 1), roughness=0.78, image=denim_img),
        "pants_cuff": make_pbr_material("DenimCuff", (0.08, 0.29, 0.72), roughness=0.80),
        "shoe": make_pbr_material("ShoeWhite", (0.97, 0.97, 0.97), roughness=0.45),
        "sole": make_pbr_material("ShoeSole", (0.84, 0.84, 0.86), roughness=0.72),
        "eye_white": make_pbr_material("EyeWhite", (0.99, 0.99, 0.99), roughness=0.18),
        "iris": make_pbr_material("EyeIris", (0.24, 0.12, 0.06), roughness=0.12),
        "pupil": make_pbr_material("EyePupil", (0.02, 0.02, 0.02), roughness=0.08),
        "mouth_bg": make_pbr_material("MouthBg", (0.35, 0.08, 0.10), roughness=0.55),
        "teeth": make_pbr_material("Teeth", (0.98, 0.98, 0.98), roughness=0.22),
        "tongue": make_pbr_material("Tongue", (0.85, 0.32, 0.36), roughness=0.45),
    }

    head, head_accessories = create_head_and_face(mats)
    shirt, collar, pelvis, legs_and_shoes, arms_and_hands = create_torso_and_clothes(mats)
    arm_obj = create_armature()

    assign_torso_smooth_weights(shirt, arm_obj)
    assign_torso_smooth_weights(collar, arm_obj)
    assign_torso_smooth_weights(pelvis, arm_obj)

    assign_rigid_weight(head, arm_obj, "head")
    for acc in head_accessories:
        assign_rigid_weight(acc, arm_obj, "head")

    for side, sleeve, arm, hand_parts in arms_and_hands:
        sx = 1 if side == "L" else -1
        assign_sleeve_weights(sleeve, arm_obj, f"upper_arm.{side}", sx)
        assign_limb_weights(arm, arm_obj, f"upper_arm.{side}", f"forearm.{side}", split_z=0.75, band=0.045)
        for hp in hand_parts:
            assign_rigid_weight(hp, arm_obj, f"hand.{side}")

    for side, leg_objs in legs_and_shoes:
        leg, cuff, pocket, ankle, shoe_upper, sole, *laces = leg_objs
        assign_rigid_weight(pocket, arm_obj, "hips")
        assign_limb_weights(leg, arm_obj, f"thigh.{side}", f"shin.{side}", split_z=0.31, band=0.045)
        assign_rigid_weight(cuff, arm_obj, f"shin.{side}")
        assign_rigid_weight(ankle, arm_obj, f"shin.{side}")
        assign_rigid_weight(shoe_upper, arm_obj, f"foot.{side}")
        assign_rigid_weight(sole, arm_obj, f"foot.{side}")
        for lace in laces:
            assign_rigid_weight(lace, arm_obj, f"foot.{side}")

    create_animations(arm_obj)
    # Reativa as NLA tracks somente para o exportador glTF
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False

    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format='GLB',
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
        export_apply=False,
    )
    print(f"GLB exportado com sucesso em: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
