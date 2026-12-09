import os
import math
import time
import tempfile
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

INPUT_PATH = r"C:\IA\RUN3D\assets_pipeline\LULINHA_3D.glb"
OUTPUT_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"
TARGET_HEIGHT = 1.50
TARGET_TRIS = 24000


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_uv_classifier(mesh_obj):
    img = None
    for im in bpy.data.images:
        if "basecolor" in im.name.lower() or "image_0" in im.name.lower():
            img = im
            break
    if img is None and bpy.data.images:
        img = bpy.data.images[0]

    w, ih = img.size[0], img.size[1]
    px = list(img.pixels)

    def sample_rgb(u, v):
        ix = max(0, min(w - 1, int((u % 1.0) * w)))
        iy = max(0, min(ih - 1, int((v % 1.0) * ih)))
        idx = (iy * w + ix) * 4
        return px[idx], px[idx + 1], px[idx + 2]

    def classify_rgb(r, g, b):
        if b > r + 0.08:
            return "JEANS"
        if r > 0.25 and g < r * 0.43 and b < r * 0.43:
            return "SHIRT"
        return "SKIN"

    uv_layer = mesh_obj.data.uv_layers.active.data
    shirt_uv = jeans_uv = skin_uv = None
    for p in mesh_obj.data.polygons:
        c = sum((mesh_obj.data.vertices[vi].co for vi in p.vertices), Vector()) / len(p.vertices)
        u = sum(uv_layer[li].uv[0] for li in p.loop_indices) / len(p.loop_indices)
        v = sum(uv_layer[li].uv[1] for li in p.loop_indices) / len(p.loop_indices)
        r, g, b = sample_rgb(u, v)
        if shirt_uv is None and 0.62 <= c.z <= 0.74 and abs(c.x) < 0.06 and c.y < -0.05:
            if r > 0.55 and g < 0.18 and b < 0.18:
                shirt_uv = Vector((u, v))
        if jeans_uv is None and 0.32 <= c.z <= 0.42 and 0.05 < abs(c.x) < 0.12 and c.y < -0.04:
            if b > r + 0.18:
                jeans_uv = Vector((u, v))
        if skin_uv is None and 0.60 <= c.z <= 0.66 and abs(c.x) > 0.20 and c.y < -0.01:
            if r > 0.60 and g > 0.38 and b > 0.26 and r > g > b:
                skin_uv = Vector((u, v))
        if shirt_uv and jeans_uv and skin_uv:
            break
    return sample_rgb, classify_rgb, shirt_uv, jeans_uv, skin_uv


def normalize_weld_decimate(mesh_obj):
    t0 = time.time()
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for obj in list(bpy.data.objects):
        if obj != mesh_obj and obj.type == 'EMPTY':
            bpy.data.objects.remove(obj, do_unlink=True)

    # 1) Solda costuras UV duplicadas antes do Decimate para evitar qualquer rachadura
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.00015)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh_obj.data.validate(verbose=False)
    print(f"Costuras UV soldadas em {time.time() - t0:.1f}s -> verts={len(mesh_obj.data.vertices)}")

    # 2) Normaliza altura (1.50m), centraliza tronco em X=0, Y=0 e apoia os pés em Z=0
    verts = mesh_obj.data.vertices
    zs = [v.co.z for v in verts]
    min_z, max_z = min(zs), max(zs)
    h = max(0.01, max_z - min_z)
    scale = TARGET_HEIGHT / h
    torso_vs = [v.co for v in verts if 0.35 < (v.co.z - min_z) / h < 0.55]
    cx = (min(v.x for v in torso_vs) + max(v.x for v in torso_vs)) * 0.5 if torso_vs else 0.0
    cy = (min(v.y for v in torso_vs) + max(v.y for v in torso_vs)) * 0.5 if torso_vs else 0.0

    for v in verts:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale
    mesh_obj.data.update()

    # 3) Decimate limpo para mobile (~24k tris preservando rosto, chapéu e dobras)
    t1 = time.time()
    polys = len(mesh_obj.data.polygons)
    if polys > TARGET_TRIS:
        mod = mesh_obj.modifiers.new("MobileDecimate", 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = max(0.002, min(1.0, TARGET_TRIS / float(polys)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mesh_obj.data.validate(verbose=False)
    print(f"Decimate concluído em {time.time() - t1:.1f}s -> verts={len(mesh_obj.data.vertices)}, polys={len(mesh_obj.data.polygons)}")


def optimize_textures_for_mobile():
    scene = bpy.context.scene
    prev_fmt = scene.render.image_settings.file_format
    prev_q = scene.render.image_settings.quality

    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        name_lo = img.name.lower()
        cs = img.colorspace_settings.name
        is_basecolor = "basecolor" in name_lo or cs == "sRGB"
        is_normal = "normal" in name_lo

        if is_basecolor:
            target_dim = 1024
            fmt, ext, q = "JPEG", "jpg", 88
        elif is_normal:
            target_dim = 512
            fmt, ext, q = "PNG", "png", 90
        else:
            target_dim = 512
            fmt, ext, q = "JPEG", "jpg", 82

        new_w = min(w, target_dim)
        new_h = min(h, target_dim)
        if w != new_w or h != new_h:
            img.scale(new_w, new_h)

        tmp_path = os.path.join(tempfile.gettempdir(), f"{os.path.splitext(img.name)[0]}_opt.{ext}")
        scene.render.image_settings.file_format = fmt
        scene.render.image_settings.quality = q
        img.file_format = fmt
        img.filepath_raw = tmp_path
        img.save()

        if img.packed_file:
            img.unpack(method='REMOVE')
        img.filepath = tmp_path
        img.reload()
        img.colorspace_settings.name = cs
        img.pack()
        print(f"Textura otimizada: {img.name} {w}x{h} -> {new_w}x{new_h} ({fmt}, {len(img.packed_file.data)} bytes)")

    scene.render.image_settings.file_format = prev_fmt
    scene.render.image_settings.quality = prev_q


def flood_arm_strict(bm, seed_co, sx, z_limit=0.672, min_x=0.148):
    elbow = min(bm.verts, key=lambda v: (v.co - seed_co).length)
    q = [elbow]
    seen = {elbow.index}
    for v in q:
        for e in v.link_edges:
            nv = e.other_vert(v)
            if nv.index not in seen and nv.co.z < z_limit and nv.co.x * sx >= min_x:
                seen.add(nv.index)
                q.append(nv)
    return {bm.verts[i] for i in seen}


def walk_loop_ordered(loop_edges, wrist_center, front_axis, palm_normal):
    adj = {}
    for e in loop_edges:
        v1, v2 = e.verts[0], e.verts[1]
        adj.setdefault(v1, []).append(v2)
        adj.setdefault(v2, []).append(v1)
    if not adj:
        return []
    # Comeca no vertice mais alinhado com +front_axis e anda topologicamente sem cruzamentos
    start = max(adj.keys(), key=lambda v: (v.co - wrist_center).dot(front_axis))
    ordered = [start]
    prev = None
    cur = start
    for _ in range(len(adj) - 1):
        nbrs = [nv for nv in adj.get(cur, []) if nv != prev]
        if not nbrs:
            break
        nxt = nbrs[0]
        if nxt == start:
            break
        ordered.append(nxt)
        prev, cur = cur, nxt
    # Garante sentido consistente ao redor do pulso (+palm_normal x +front_axis)
    if len(ordered) >= 3:
        a0 = math.atan2((ordered[0].co - wrist_center).dot(palm_normal), (ordered[0].co - wrist_center).dot(front_axis))
        a1 = math.atan2((ordered[1].co - wrist_center).dot(palm_normal), (ordered[1].co - wrist_center).dot(front_axis))
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        if da < 0:
            ordered = [ordered[0]] + list(reversed(ordered[1:]))
    return ordered


def build_sculpted_child_hand_mesh(voxel_size=0.0014):
    temp_bm = bmesh.new()

    def add_ellipsoid(center, rx, ry, rz, u_segs=14, v_segs=10, rot_euler=None):
        mat = Matrix.Translation(center)
        if rot_euler:
            mat = mat @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        mat = mat @ Matrix.Diagonal((rx, ry, rz, 1.0))
        bmesh.ops.create_uvsphere(temp_bm, u_segments=u_segs, v_segments=v_segs, radius=1.0, matrix=mat)

    def add_finger_chain(base_pt, dir_vec, palm_vec, seg_lengths, radii, curls):
        cur_p = Vector(base_pt)
        cur_d = Vector(dir_vec).normalized()
        bend_axis = cur_d.cross(palm_vec).normalized()
        pts = [cur_p.copy()]
        for seg_len, c_ang in zip(seg_lengths, curls):
            rot_m = Matrix.Rotation(c_ang, 3, bend_axis)
            cur_d = (rot_m @ cur_d).normalized()
            cur_p = cur_p + cur_d * seg_len
            pts.append(cur_p.copy())
        for idx in range(len(pts) - 1):
            p0, p1 = pts[idx], pts[idx + 1]
            r0, r1 = radii[idx], radii[idx + 1]
            for k in range(8):
                t = k / 7.0
                c = p0.lerp(p1, t)
                r = r0 + (r1 - r0) * t
                add_ellipsoid(c, r * 1.04, r * 0.96, r * 1.12, u_segs=10, v_segs=8)

    palm_n = Vector((0.0, 1.0, 0.0))

    # Punho cilindrico suave conectando ao antebraco sem degrau
    bmesh.ops.create_cone(
        temp_bm,
        cap_ends=True,
        cap_tris=False,
        segments=18,
        radius1=0.0185,
        radius2=0.0205,
        depth=0.020,
        matrix=Matrix.Translation((0.0, 0.0, 0.004)) @ Matrix.Diagonal((1.05, 0.86, 1.0, 1.0)),
    )
    # Palma infantil gordinha + base dos nos dos dedos + monte tenar (base do polegar)
    add_ellipsoid(Vector((0.0, 0.001, 0.025)), 0.0245, 0.0145, 0.022, u_segs=16, v_segs=12)
    add_ellipsoid(Vector((0.001, 0.002, 0.039)), 0.0225, 0.0115, 0.009, u_segs=14, v_segs=10)
    add_ellipsoid(Vector((0.0155, 0.006, 0.019)), 0.0125, 0.0115, 0.0145, u_segs=12, v_segs=10, rot_euler=(0.18, 0.22, 0.0))

    # 4 dedos com curvatura relaxada natural de crianca
    fingers = [
        ( 0.0170, 0.002, 0.041,  0.045, (0.014, 0.010, 0.0085), (0.0062, 0.0055, 0.0049, 0.0043), (0.20, 0.34, 0.30)),
        ( 0.0052, 0.003, 0.043,  0.005, (0.016, 0.011, 0.0095), (0.0064, 0.0057, 0.0051, 0.0044), (0.22, 0.36, 0.32)),
        (-0.0062, 0.002, 0.041, -0.030, (0.014, 0.010, 0.0085), (0.0060, 0.0053, 0.0047, 0.0041), (0.24, 0.38, 0.34)),
        (-0.0175, 0.000, 0.037, -0.075, (0.011, 0.0085, 0.0075), (0.0053, 0.0047, 0.0041, 0.0036), (0.26, 0.40, 0.36)),
    ]
    for fx, fy, fz, spread_x, lens, rads, curls in fingers:
        add_finger_chain(Vector((fx, fy, fz)), Vector((spread_x, 0.08, 1.0)), palm_n, lens, rads, curls)

    # Polegar anatomico oposto (sempre no lado frontal da palma)
    add_finger_chain(
        Vector((0.0195, 0.0065, 0.018)),
        Vector((0.64, 0.34, 0.68)),
        Vector((-0.3, 0.9, 0.15)).normalized(),
        (0.014, 0.011),
        (0.0076, 0.0064, 0.0053),
        (0.20, 0.30),
    )

    hm = bpy.data.meshes.new("TempHandMesh")
    temp_bm.to_mesh(hm)
    temp_bm.free()

    obj = bpy.data.objects.new("TempSculptHand", hm)
    bpy.context.collection.objects.link(obj)
    prev_active = bpy.context.view_layer.objects.active
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    m_vox = obj.modifiers.new("Vox", 'REMESH')
    m_vox.mode = 'VOXEL'
    m_vox.voxel_size = voxel_size
    m_vox.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier="Vox")

    m_sm = obj.modifiers.new("Smooth", 'SMOOTH')
    m_sm.factor = 0.5
    m_sm.iterations = 4
    bpy.ops.object.modifier_apply(modifier="Smooth")

    m_dec = obj.modifiers.new("Dec", 'DECIMATE')
    m_dec.ratio = 0.16
    bpy.ops.object.modifier_apply(modifier="Dec")

    h_bm = bmesh.new()
    h_bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(
        h_bm,
        geom=h_bm.verts[:] + h_bm.edges[:] + h_bm.faces[:],
        plane_co=(0.0, 0.0, 0.004),
        plane_no=(0.0, 0.0, 1.0),
        clear_inner=True,
        clear_outer=False,
    )
    h_bm.verts.ensure_lookup_table()
    h_bm.edges.ensure_lookup_table()
    h_bm.faces.ensure_lookup_table()
    h_bm.to_mesh(obj.data)
    h_bm.free()

    data_copy = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if prev_active and prev_active.name in bpy.data.objects:
        bpy.context.view_layer.objects.active = prev_active
    return data_copy


def create_chubby_child_hand(bm, wrist_loop_edges, hand_axis, sx, wrist_uv, uv_layer, arm_verts_set):
    lverts = list({v for e in wrist_loop_edges for v in e.verts if v.is_valid})
    wrist_center = sum((v.co for v in lverts), Vector()) / max(1, len(lverts))

    raw_in = Vector((-sx, 0.0, 0.0))
    palm_normal = (raw_in - hand_axis * raw_in.dot(hand_axis)).normalized()
    front_axis = hand_axis.cross(palm_normal).normalized()
    if front_axis.y > 0:
        front_axis = -front_axis
    # Mantem sistema ortogonal destro (front_axis x palm_normal = z_hand)
    palm_normal = hand_axis.cross(front_axis).normalized() if (front_axis.cross(palm_normal).dot(hand_axis) < 0) else palm_normal

    lverts_sorted = walk_loop_ordered(wrist_loop_edges, wrist_center, front_axis, palm_normal)
    if not lverts_sorted:
        return wrist_center, wrist_center + hand_axis * 0.08, set()

    avg_r_f = max(0.017, min(0.022, sum(abs((v.co - wrist_center).dot(front_axis)) for v in lverts_sorted) / len(lverts_sorted) * 1.25))
    avg_r_p = max(0.015, min(0.019, sum(abs((v.co - wrist_center).dot(palm_normal)) for v in lverts_sorted) / len(lverts_sorted) * 1.25))
    for v in lverts_sorted:
        ang = math.atan2((v.co - wrist_center).dot(palm_normal), (v.co - wrist_center).dot(front_axis))
        tgt = wrist_center + front_axis * (avg_r_f * math.cos(ang)) + palm_normal * (avg_r_p * math.sin(ang))
        v.co = v.co.lerp(tgt, 0.65)

    hand_mesh_data = build_sculpted_child_hand_mesh()
    hbm = bmesh.new()
    hbm.from_mesh(hand_mesh_data)
    bpy.data.meshes.remove(hand_mesh_data)

    # Ajusta escala X/Y da mao ao diametro real do punho da crianca e transforma para o espaco mundial do punho
    h_bndry_verts = [v for v in hbm.verts if v.is_boundary]
    if h_bndry_verts:
        hr_x = max(0.008, max(abs(v.co.x) for v in h_bndry_verts))
        hr_y = max(0.008, max(abs(v.co.y) for v in h_bndry_verts))
        scale_x = avg_r_f / hr_x
        scale_y = avg_r_p / hr_y
    else:
        scale_x = scale_y = 1.0

    # Preserva quiralidade correta da palma (+Y local -> palm_normal) sem inverter faces!
    basis_rot = Matrix((front_axis, palm_normal, hand_axis)).transposed()
    v_map = {}
    hand_verts_created = set()
    for hv in hbm.verts:
        local_p = Vector((hv.co.x * scale_x, hv.co.y * scale_y, max(0.0, hv.co.z - 0.004) + 0.006))
        world_p = wrist_center + basis_rot @ local_p
        nv = bm.verts.new(world_p)
        v_map[hv.index] = nv
        arm_verts_set.add(nv)
        hand_verts_created.add(nv)

    flip_winding = basis_rot.determinant() < 0
    for hf in hbm.faces:
        f_verts = [v_map[v.index] for v in hf.verts]
        if flip_winding:
            f_verts = list(reversed(f_verts))
        try:
            nf = bm.faces.new(f_verts)
            nf.smooth = True
            for lp in nf.loops:
                lp[uv_layer].uv = wrist_uv
        except ValueError:
            pass
    hbm.free()

    # Extrai e ordena o anel aberto do punho recem-criado da mao
    bm.edges.ensure_lookup_table()
    hand_wrist_edges = [
        e for e in bm.edges
        if e.is_boundary and all(v in hand_verts_created for v in e.verts)
    ]
    hand_wrist_center = sum(
        (v.co for e in hand_wrist_edges for v in e.verts), Vector()
    ) / max(1, len(hand_wrist_edges) * 2)
    hand_ring = walk_loop_ordered(hand_wrist_edges, hand_wrist_center, front_axis, palm_normal)

    # Costura os dois anéis (antebraco <-> mao) por varredura angular monotona sem cruzamentos
    def ring_angles(ring_vs, center_pt):
        angs = []
        for v in ring_vs:
            a = math.atan2((v.co - center_pt).dot(palm_normal), (v.co - center_pt).dot(front_axis))
            if a < 0:
                a += 2.0 * math.pi
            angs.append(a)
        return angs

    if hand_ring and len(hand_ring) >= 3 and len(lverts_sorted) >= 3:
        a_f = ring_angles(lverts_sorted, wrist_center)
        a_h = ring_angles(hand_ring, hand_wrist_center)
        # Rotaciona ambos os anéis para começar no menor ângulo >= 0
        sf = min(range(len(a_f)), key=lambda idx: a_f[idx])
        sh = min(range(len(a_h)), key=lambda idx: a_h[idx])
        rf = lverts_sorted[sf:] + lverts_sorted[:sf]
        rh = hand_ring[sh:] + hand_ring[:sh]
        af = a_f[sf:] + a_f[:sf]
        ah = a_h[sh:] + a_h[:sh]

        nf_len, nh_len = len(rf), len(rh)
        i_f, i_h = 0, 0
        while i_f < nf_len or i_h < nh_len:
            cur_f = rf[i_f % nf_len]
            nxt_f = rf[(i_f + 1) % nf_len]
            cur_h = rh[i_h % nh_len]
            nxt_h = rh[(i_h + 1) % nh_len]
            val_f = af[(i_f + 1) % nf_len] + (2 * math.pi if i_f + 1 >= nf_len else 0.0)
            val_h = ah[(i_h + 1) % nh_len] + (2 * math.pi if i_h + 1 >= nh_len else 0.0)
            try:
                if i_h >= nh_len or (i_f < nf_len and val_f <= val_h):
                    tri = bm.faces.new((cur_f, nxt_f, cur_h))
                    i_f += 1
                else:
                    tri = bm.faces.new((cur_f, nxt_h, cur_h))
                    i_h += 1
                tri.smooth = True
                for lp in tri.loops:
                    lp[uv_layer].uv = wrist_uv
            except ValueError:
                if i_f < nf_len:
                    i_f += 1
                else:
                    i_h += 1

    # Suaviza levemente a transicao do punho para eliminar qualquer vinco
    bmesh.ops.smooth_vert(
        bm,
        verts=list(set(lverts_sorted) | set(hand_ring)),
        factor=0.38,
        use_axis_x=True,
        use_axis_y=True,
        use_axis_z=True,
    )

    return wrist_center, wrist_center + hand_axis * 0.082, hand_verts_created


def separate_and_rebuild_arms(mesh_obj):
    sample_rgb, classify_rgb, shirt_uv, jeans_uv, skin_uv = get_uv_classifier(mesh_obj)

    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.active

    arm_landmarks = {}

    for side, sx, cx_cut in [("L", 1, 0.162), ("R", -1, -0.156)]:
        local_shirt_uv = shirt_uv
        local_jeans_uv = jeans_uv
        best_shirt_score = 0.0
        for f in bm.faces:
            c = f.calc_center_median()
            if 0.46 <= c.z <= 0.64 and 0.06 <= c.x * sx <= 0.135 and -0.09 <= c.y <= 0.06:
                u = sum(lp[uv_layer].uv[0] for lp in f.loops) / len(f.loops)
                v = sum(lp[uv_layer].uv[1] for lp in f.loops) / len(f.loops)
                r, g, b = sample_rgb(u, v)
                score = r - max(g, b)
                if r > 0.50 and g < 0.20 and b < 0.20 and 0.55 <= c.z <= 0.63 and score > best_shirt_score:
                    best_shirt_score = score
                    local_shirt_uv = Vector((u, v))
                elif b > r + 0.16 and 0.46 <= c.z <= 0.50:
                    local_jeans_uv = Vector((u, v))
        side_hem_z = 0.525

        cut_x = cx_cut
        bridge_faces = []
        for f in bm.faces:
            c = f.calc_center_median()
            if 0.490 <= c.z <= 0.660 and -0.105 <= c.y <= 0.090:
                xs = [v.co.x * sx for v in f.verts]
                if (min(xs) < abs(cut_x) < max(xs) or abs(c.x * sx - abs(cut_x)) < 0.008) and 0.135 <= c.x * sx <= 0.195:
                    bridge_faces.append(f)

        if bridge_faces:
            bmesh.ops.delete(bm, geom=bridge_faces, context='FACES')
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        for _ in range(6):
            elbow = min(bm.verts, key=lambda v: (v.co - Vector((sx * 0.25, 0.01, 0.64))).length)
            q = [elbow]
            seen = {elbow.index}
            for v in q:
                for e in v.link_edges:
                    nv = e.other_vert(v)
                    if nv.index not in seen and nv.co.z < 0.672:
                        seen.add(nv.index)
                        q.append(nv)
            leaked = [bm.verts[i] for i in seen if bm.verts[i].co.x * sx < abs(cut_x) - 0.008]
            if not leaked:
                break
            leaked_set = set(leaked)
            cut_more = [
                f for f in bm.faces
                if any(v in leaked_set for v in f.verts)
                and f.calc_center_median().z < 0.670
                and 0.125 <= f.calc_center_median().x * sx <= abs(cut_x) + 0.018
            ]
            if not cut_more:
                break
            bmesh.ops.delete(bm, geom=cut_more, context='FACES')
            bm.verts.ensure_lookup_table()
            bm.edges.ensure_lookup_table()
            bm.faces.ensure_lookup_table()
            cap_faces_created = {cf for cf in cap_faces_created if cf.is_valid}

        arm_verts_set = flood_arm_strict(bm, Vector((sx * 0.25, 0.01, 0.64)), sx, z_limit=0.672, min_x=0.148)

        torso_open = [
            e for e in bm.edges
            if e.is_boundary and not any(v in arm_verts_set for v in e.verts)
            and any(0.47 <= v.co.z <= 0.655 and 0.10 <= v.co.x * sx <= 0.22 for v in e.verts)
        ]
        torso_cap_verts = set()
        cap_faces_created = set()
        visited = set()
        for se in torso_open:
            if se in visited:
                continue
            comp = []
            stack = [se]
            visited.add(se)
            while stack:
                ce = stack.pop()
                comp.append(ce)
                for v in ce.verts:
                    for ne in v.link_edges:
                        if ne in torso_open and ne not in visited:
                            visited.add(ne)
                            stack.append(ne)
            lverts = list({v for e in comp for v in e.verts if v.is_valid})
            if len(lverts) < 3:
                continue
            center_co = sum((v.co for v in lverts), Vector()) / len(lverts)
            cv = bm.verts.new(center_co)
            torso_cap_verts.update(lverts)
            torso_cap_verts.add(cv)
            for e in comp:
                v1, v2 = e.verts[0], e.verts[1]
                if v1 == v2 or not (v1.is_valid and v2.is_valid):
                    continue
                try:
                    nf = bm.faces.new((v1, v2, cv))
                    cap_faces_created.add(nf)
                    ez = (v1.co.z + v2.co.z) * 0.5
                    cap_uv = local_shirt_uv if ez >= side_hem_z else local_jeans_uv
                    for lp in nf.loops:
                        lp[uv_layer].uv = cap_uv
                except ValueError:
                    pass

        waist_ring = set(torso_cap_verts)
        for _ in range(2):
            for v in list(waist_ring):
                for e in v.link_edges:
                    ov = e.other_vert(v)
                    if ov not in arm_verts_set and 0.48 <= ov.co.z <= 0.65:
                        waist_ring.add(ov)

        # Recorta rente na altura da barra da camisa (side_hem_z) para eliminar zigue-zague vermelho/azul na cintura
        side_hem_faces = [
            f for f in bm.faces
            if not any(v in arm_verts_set for v in f.verts)
            and (any(v in waist_ring for v in f.verts) or (
                0.485 <= f.calc_center_median().z <= 0.565
                and 0.095 <= f.calc_center_median().x * sx <= 0.185
                and -0.105 <= f.calc_center_median().y <= 0.095
            ))
        ]
        if side_hem_faces:
            hem_geom = set(side_hem_faces)
            for f in side_hem_faces:
                hem_geom.update(f.edges)
                hem_geom.update(f.verts)
            bmesh.ops.bisect_plane(
                bm,
                geom=list(hem_geom),
                plane_co=(0.0, 0.0, side_hem_z),
                plane_no=(0.0, 0.0, 1.0),
                clear_outer=False,
                clear_inner=False,
            )
            bm.verts.ensure_lookup_table()
            bm.edges.ensure_lookup_table()
            bm.faces.ensure_lookup_table()
            cap_faces_created = {cf for cf in cap_faces_created if cf.is_valid}

        # Limpa qualquer canto UV de pele/sombra na lateral do tronco e alinha a costura camisa/jeans
        for f in bm.faces:
            if not any(v in arm_verts_set for v in f.verts):
                c = f.calc_center_median()
                if f in cap_faces_created or any(v in waist_ring for v in f.verts) or (
                    0.485 <= c.z <= 0.640 and 0.100 <= c.x * sx <= 0.185 and -0.105 <= c.y <= 0.095
                ):
                    has_bad = False
                    for lp in f.loops:
                        r, g, b = sample_rgb(lp[uv_layer].uv[0], lp[uv_layer].uv[1])
                        is_shirt = (r > 0.45 and g < r * 0.36 and b < r * 0.36)
                        is_jeans = (b > r + 0.10)
                        if (c.z >= side_hem_z and not is_shirt) or (c.z < side_hem_z and not is_jeans):
                            has_bad = True
                            break
                    if has_bad:
                        rep_uv = local_shirt_uv if c.z >= side_hem_z else local_jeans_uv
                        for lp in f.loops:
                            lp[uv_layer].uv = rep_uv

        if torso_cap_verts:
            for v in waist_ring:
                if abs(v.co.x) > 0.145:
                    v.co.x = sx * 0.145
            for _ in range(8):
                bmesh.ops.smooth_vert(bm, verts=list(waist_ring), factor=0.58, use_axis_x=True, use_axis_y=True, use_axis_z=True)

        # Bissecção plana no punho
        arm_faces = [f for f in bm.faces if all(v in arm_verts_set for v in f.verts)]
        arm_geom = set(arm_faces)
        for f in arm_faces:
            arm_geom.update(f.edges)
            arm_geom.update(f.verts)

        wrist_plane_co = Vector((sx * 0.212, 0.010 if sx > 0 else -0.018, 0.590))
        wrist_plane_no = Vector((-sx * 0.34, -0.25 if sx > 0 else -0.20, -0.90)).normalized()

        bmesh.ops.bisect_plane(
            bm,
            geom=list(arm_geom),
            plane_co=wrist_plane_co,
            plane_no=wrist_plane_no,
            clear_outer=False,
            clear_inner=False,
        )
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        arm_verts_set = flood_arm_strict(bm, Vector((sx * 0.25, 0.01, 0.64)), sx, z_limit=0.672, min_x=0.148)
        fist_del = [
            f for f in bm.faces
            if all(v in arm_verts_set for v in f.verts)
            and (f.calc_center_median() - wrist_plane_co).dot(wrist_plane_no) > 0.001
        ]
        if fist_del:
            bmesh.ops.delete(bm, geom=fist_del, context='FACES')
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        for ov in [v for v in list(arm_verts_set) if not v.is_valid or len(v.link_faces) == 0]:
            arm_verts_set.discard(ov)
            if ov.is_valid:
                bm.verts.remove(ov)
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        # Amostra a cor media real da pele na borda do punho para zero degrau de cor entre antebraco e mao
        wrist_uv = skin_uv
        skin_samples = []
        for f in bm.faces:
            if any(v in arm_verts_set and v.is_boundary for v in f.verts):
                u = sum(lp[uv_layer].uv[0] for lp in f.loops) / len(f.loops)
                v = sum(lp[uv_layer].uv[1] for lp in f.loops) / len(f.loops)
                r, g, b = sample_rgb(u, v)
                if r > 0.50 and g > 0.28 and b > 0.18 and r > g >= b:
                    skin_samples.append((r, g, b, u, v))
        if skin_samples:
            avg_r = sum(x[0] for x in skin_samples) / len(skin_samples)
            avg_g = sum(x[1] for x in skin_samples) / len(skin_samples)
            avg_b = sum(x[2] for x in skin_samples) / len(skin_samples)
            best_s = min(skin_samples, key=lambda x: (x[0] - avg_r) ** 2 + (x[1] - avg_g) ** 2 + (x[2] - avg_b) ** 2)
            wrist_uv = Vector((best_s[3], best_s[4]))

        full_arm = flood_arm_strict(bm, Vector((sx * 0.24, 0.02, 0.645)), sx, z_limit=0.722, min_x=0.175)
        full_arm.update(v for v in arm_verts_set if v.is_valid)

        shoulder_pivot = Vector((sx * 0.155, 0.015, 0.755))
        upper_rot = Euler((0.0, 0.20 * sx, 0.0), 'XYZ').to_matrix()
        for v in full_arm:
            if not v.is_valid:
                continue
            w_sh = max(0.0, min(1.0, (0.722 - v.co.z) / 0.045))
            w_sh = w_sh * w_sh * (3.0 - 2.0 * w_sh)
            if w_sh > 0.0:
                v.co = v.co.lerp(shoulder_pivot + upper_rot @ (v.co - shoulder_pivot), w_sh)

        elbow_pivot = upper_rot @ (Vector((sx * 0.238, 0.030 if sx > 0 else 0.005, 0.678)) - shoulder_pivot) + shoulder_pivot
        forearm_rot = Euler((0.12, -0.78 * sx, 0.0), 'XYZ').to_matrix()
        dir_ew = (upper_rot @ Vector((-sx * 0.35, -0.15, -0.92))).normalized()
        elbow_band = []
        for v in full_arm:
            if not v.is_valid:
                continue
            rel = v.co - elbow_pivot
            proj = rel.dot(dir_ew)
            w = max(0.0, min(1.0, (proj + 0.025) / 0.080))
            w = w * w * (3.0 - 2.0 * w)
            if 0.05 < w < 0.95:
                elbow_band.append(v)
            if w > 0.0:
                v.co = v.co.lerp(elbow_pivot + forearm_rot @ rel, w)
        if elbow_band:
            bmesh.ops.smooth_vert(bm, verts=elbow_band, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)

        forearm_skin_verts = [
            v for v in full_arm
            if v.is_valid and not v.is_boundary and 0.605 <= v.co.z <= 0.685
        ]
        if forearm_skin_verts:
            for _ in range(3):
                bmesh.ops.smooth_vert(bm, verts=forearm_skin_verts, factor=0.45, use_axis_x=True, use_axis_y=True, use_axis_z=True)

        wrist_edges = [
            e for e in bm.edges
            if e.is_boundary and any(v in full_arm for v in e.verts)
        ]
        wvis = set()
        wloops = []
        for se in wrist_edges:
            if se in wvis:
                continue
            comp = []
            st = [se]
            wvis.add(se)
            while st:
                ce = st.pop()
                comp.append(ce)
                for v in ce.verts:
                    for ne in v.link_edges:
                        if ne in wrist_edges and ne not in wvis:
                            wvis.add(ne)
                            st.append(ne)
            wloops.append(comp)
        wloops.sort(key=len, reverse=True)
        wrist_c = elbow_pivot + Vector((sx * 0.03, -0.02, -0.09))
        hand_tip = wrist_c + Vector((sx * 0.02, -0.02, -0.07))
        hand_verts_created = set()
        if wloops:
            hand_axis = (forearm_rot @ (upper_rot @ wrist_plane_no)).normalized()
            wrist_c, hand_tip, hand_verts_created = create_chubby_child_hand(
                bm, wloops[0], hand_axis, sx, wrist_uv, uv_layer, full_arm
            )

        arm_landmarks[side] = {
            "shoulder": shoulder_pivot,
            "elbow": elbow_pivot,
            "wrist": wrist_c,
            "hand_tip": hand_tip,
            "hand_verts_co": [v.co.copy() for v in hand_verts_created if v.is_valid],
        }

    # Remove micro-fragmentos soltos (< 25 vértices)
    bm.verts.ensure_lookup_table()
    visited = set()
    to_del = []
    for v in bm.verts:
        if v.index in visited:
            continue
        q = [v]
        visited.add(v.index)
        for cur in q:
            for e in cur.link_edges:
                nv = e.other_vert(cur)
                if nv.index not in visited:
                    visited.add(nv.index)
                    q.append(nv)
        if len(q) < 25:
            to_del.extend(q)
    if to_del:
        print(f"Removidos {len(to_del)} micro-vértices soltos")
        bmesh.ops.delete(bm, geom=to_del, context='VERTS')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.update()
    return arm_landmarks


def add_facial_shape_keys(mesh_obj):
    sample_rgb, _, _, _, _ = get_uv_classifier(mesh_obj)
    uv_layer = mesh_obj.data.uv_layers.active.data

    teeth_verts = set()
    straw_or_hair_verts = set()
    for p in mesh_obj.data.polygons:
        c = sum((mesh_obj.data.vertices[vi].co for vi in p.vertices), Vector()) / len(p.vertices)
        u = sum(uv_layer[li].uv[0] for li in p.loop_indices) / len(p.loop_indices)
        v = sum(uv_layer[li].uv[1] for li in p.loop_indices) / len(p.loop_indices)
        r, g, b = sample_rgb(u, v)
        if 0.968 <= c.z <= 1.060 and abs(c.x) < 0.125 and -0.238 < c.y < -0.155:
            if r > 0.56 and g > 0.56 and b > 0.56:
                teeth_verts.update(p.vertices)
        if c.z > 1.240 and c.y < -0.12:
            if (r > 0.35 and b > 0.25 and (r - b) < 0.26) or (r < 0.24 and g < 0.18 and b < 0.14):
                straw_or_hair_verts.update(p.vertices)

    mesh_obj.shape_key_add(name="Basis", from_mix=False)
    sk_talk_a = mesh_obj.shape_key_add(name="Talk_A", from_mix=False)
    sk_talk_m = mesh_obj.shape_key_add(name="Talk_M", from_mix=False)
    sk_shout = mesh_obj.shape_key_add(name="Shout", from_mix=False)
    sk_surprise = mesh_obj.shape_key_add(name="Surprise", from_mix=False)
    sk_smile = mesh_obj.shape_key_add(name="Smile", from_mix=False)
    sk_blink = mesh_obj.shape_key_add(name="Blink", from_mix=False)

    for kb in mesh_obj.data.shape_keys.key_blocks:
        if kb.name != "Basis":
            kb.value = 0.0

    mouth_cx = -0.022
    mouth_cz = 0.972
    eye_l = Vector((0.065, -0.202, 1.199))
    eye_r = Vector((-0.111, -0.227, 1.204))

    def smooth01(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    for idx, v in enumerate(mesh_obj.data.vertices):
        co = v.co
        p_talk_a = co.copy()
        p_talk_m = co.copy()
        p_shout = co.copy()
        p_surp = co.copy()
        p_smile = co.copy()
        p_blink = co.copy()

        if co.z > 0.87 and co.y < -0.08:
            dx_m = co.x - mouth_cx
            lip_line_z = mouth_cz + 2.8 * (dx_m ** 2)

            if idx not in teeth_verts and abs(dx_m) < 0.115 and 0.885 <= co.z <= lip_line_z + 0.008 and co.y < -0.105:
                wx = smooth01(1.0 - abs(dx_m) / 0.115)
                wy = smooth01((-co.y - 0.105) / 0.11)
                wz_top = smooth01((lip_line_z + 0.008 - co.z) / 0.020)
                wz_bot = smooth01((co.z - 0.885) / 0.045)
                jaw_w = wx * wy * wz_top * wz_bot

                if jaw_w > 0.001:
                    p_talk_a += Vector((0.0, 0.005 * jaw_w, -0.026 * jaw_w))
                    lip_focus = smooth01(1.0 - abs(co.z - 0.955) / 0.055)
                    p_talk_m += Vector((0.0, -0.004 * jaw_w * lip_focus, 0.024 * jaw_w * lip_focus))
                    p_shout += Vector((0.0, 0.012 * jaw_w, -0.048 * jaw_w))
                    corner_in = -dx_m * 0.16 * wx * smooth01(1.0 - abs(co.z - 0.960) / 0.055)
                    p_surp += Vector((corner_in, 0.004 * jaw_w - 0.006 * wx * wz_top, -0.032 * jaw_w))

            if idx not in teeth_verts and abs(dx_m) < 0.100 and 1.005 <= co.z <= 1.055 and co.y < -0.175:
                wx = smooth01(1.0 - abs(dx_m) / 0.100)
                wy = smooth01((-co.y - 0.175) / 0.065)
                wz = smooth01(1.0 - abs(co.z - 1.025) / 0.030)
                ul_w = wx * wy * wz
                if ul_w > 0.001:
                    p_talk_a += Vector((0.0, -0.002 * ul_w, 0.004 * ul_w))
                    p_talk_m += Vector((0.0, -0.003 * ul_w, -0.012 * ul_w))
                    p_shout += Vector((dx_m * 0.05 * ul_w, -0.003 * ul_w, 0.009 * ul_w))
                    p_surp += Vector((-dx_m * 0.14 * ul_w, -0.007 * ul_w, 0.004 * ul_w))

            for side_sx in (-1, 1):
                corner_pt = Vector((mouth_cx + side_sx * 0.072, -0.205, 1.005))
                d_c = (co - corner_pt).length
                if d_c < 0.060 and idx not in teeth_verts:
                    cw = smooth01(1.0 - d_c / 0.060)
                    p_smile += Vector((side_sx * 0.008 * cw, 0.006 * cw, 0.013 * cw))
                    p_shout += Vector((side_sx * 0.007 * cw, 0.003 * cw, 0.005 * cw))

            if idx not in straw_or_hair_verts and co.y > -0.260:
                for ec in (eye_l, eye_r):
                    brow_c = ec + Vector((0.0, -0.015, 0.065))
                    d_b = math.hypot((co.x - brow_c.x) * 0.85, (co.z - brow_c.z) * 1.8)
                    if d_b < 0.062 and co.y < ec.y + 0.03 and co.z < 1.258:
                        bw = smooth01(1.0 - d_b / 0.062)
                        p_shout += Vector((0.0, 0.0, 0.010 * bw))
                        p_surp += Vector((0.0, 0.0, 0.013 * bw))

                    # Piscar/semicerrar expressivo sem encostar na aba do chapéu
                    dx_e = (co.x - ec.x) / 0.060
                    if abs(dx_e) < 1.0 and 1.195 <= co.z <= 1.250 and co.y < ec.y + 0.025:
                        ex_w = smooth01(1.0 - abs(dx_e))
                        ez_w = smooth01(1.0 - abs(co.z - 1.236) / 0.020)
                        ey_w = smooth01((ec.y + 0.025 - co.y) / 0.055)
                        bl_w = ex_w * ez_w * ey_w
                        if bl_w > 0.001:
                            p_blink += Vector((0.0, -0.012 * bl_w, -0.038 * bl_w))
                            p_surp += Vector((0.0, 0.0, 0.005 * bl_w))
                            p_shout += Vector((0.0, 0.0, 0.004 * bl_w))

                    if abs(dx_e) < 1.0 and 1.132 <= co.z <= 1.182 and co.y < ec.y + 0.025:
                        ex_w = smooth01(1.0 - abs(dx_e))
                        ez_w = smooth01(1.0 - abs(co.z - 1.158) / 0.025)
                        ey_w = smooth01((ec.y + 0.025 - co.y) / 0.055)
                        ll_w = ex_w * ez_w * ey_w
                        if ll_w > 0.001:
                            p_blink += Vector((0.0, -0.006 * ll_w, 0.018 * ll_w))
                            p_smile += Vector((0.0, -0.002 * ll_w, 0.006 * ll_w))

        sk_talk_a.data[idx].co = p_talk_a
        sk_talk_m.data[idx].co = p_talk_m
        sk_shout.data[idx].co = p_shout
        sk_surprise.data[idx].co = p_surp
        sk_smile.data[idx].co = p_smile
        sk_blink.data[idx].co = p_blink


def create_armature(arm_landmarks):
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

    add_bone("hips", (0.0, 0.0, 0.475), (0.0, 0.0, 0.590))
    add_bone("spine", (0.0, 0.0, 0.590), (0.0, 0.0, 0.700), "hips", True)
    add_bone("chest", (0.0, 0.0, 0.700), (0.0, 0.0, 0.835), "spine", True)
    add_bone("neck", (-0.006, 0.0, 0.835), (-0.015, 0.0, 0.905), "chest", True)
    add_bone("head", (-0.015, 0.0, 0.905), (-0.022, 0.0, 1.440), "neck", True)

    for side, sx in [("L", 1), ("R", -1)]:
        lm = arm_landmarks[side]
        add_bone(f"clavicle.{side}", (sx * 0.03, 0.005, 0.800), lm["shoulder"], "chest", False)
        add_bone(f"upper_arm.{side}", lm["shoulder"], lm["elbow"], f"clavicle.{side}", True)
        add_bone(f"forearm.{side}", lm["elbow"], lm["wrist"], f"upper_arm.{side}", True)
        add_bone(f"hand.{side}", lm["wrist"], lm["hand_tip"], f"forearm.{side}", True)

        add_bone(f"thigh.{side}", (sx * 0.095, 0.005, 0.470), (sx * 0.125, 0.015, 0.280), "hips", False)
        add_bone(f"shin.{side}", (sx * 0.125, 0.015, 0.280), (sx * 0.160, 0.005, 0.110), f"thigh.{side}", True)
        add_bone(f"foot.{side}", (sx * 0.160, 0.005, 0.110), (sx * 0.195, -0.095, 0.035), f"shin.{side}", True)
        add_bone(f"toe.{side}", (sx * 0.195, -0.095, 0.035), (sx * 0.215, -0.175, 0.020), f"foot.{side}", True)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def point_seg_dist_t(p, a, b):
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-10:
        return (p - a).length, 0.0
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    proj = a + ab * t
    return (p - proj).length, t


def assign_weights_capsule_smooth(mesh_obj, arm_obj, arm_landmarks):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj

    bone_segs = {}
    vg_map = {}
    for b in arm_obj.data.bones:
        bone_segs[b.name] = (b.head_local.copy(), b.tail_local.copy())
        vg_map[b.name] = mesh_obj.vertex_groups.new(name=b.name)

    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    arm_l_verts = {v.index for v in flood_arm_strict(bm, arm_landmarks["L"]["elbow"], 1, z_limit=0.672, min_x=0.148)}
    arm_r_verts = {v.index for v in flood_arm_strict(bm, arm_landmarks["R"]["elbow"], -1, z_limit=0.672, min_x=0.148)}

    for side, arm_set in [("L", arm_l_verts), ("R", arm_r_verts)]:
        h_cos = arm_landmarks[side]["hand_verts_co"]
        for v in bm.verts:
            if v.index not in arm_set and any((v.co - hc).length < 0.002 for hc in h_cos):
                arm_set.add(v.index)

    def flood_leg(seed_co):
        s = min(bm.verts, key=lambda v: (v.co - Vector(seed_co)).length)
        q = [s]
        seen = {s.index}
        for v in q:
            for e in v.link_edges:
                nv = e.other_vert(v)
                if nv.index not in seen and nv.co.z < 0.34:
                    seen.add(nv.index)
                    q.append(nv)
        return seen

    leg_l_verts = flood_leg((0.15, 0.0, 0.22))
    leg_r_verts = flood_leg((-0.15, 0.0, 0.22))
    neighbors = {v.index: [e.other_vert(v).index for e in v.link_edges] for v in bm.verts}
    bm.free()

    print(f"Ilhas riggadas -> ArmL={len(arm_l_verts)}, ArmR={len(arm_r_verts)}, LegL={len(leg_l_verts)}, LegR={len(leg_r_verts)}")
    weights = [{} for _ in range(len(mesh_obj.data.vertices))]

    def capsule_weights(co, allowed_bones, falloff=0.055):
        raw = {}
        for bname in allowed_bones:
            a, b = bone_segs[bname]
            d, _ = point_seg_dist_t(co, a, b)
            w = math.exp(-(d / falloff) ** 2)
            if w > 1e-4:
                raw[bname] = w
        tot = sum(raw.values())
        if tot < 1e-6:
            best_b = min(allowed_bones, key=lambda bn: point_seg_dist_t(co, *bone_segs[bn])[0])
            return {best_b: 1.0}
        return {k: val / tot for k, val in raw.items()}

    for v in mesh_obj.data.vertices:
        idx = v.index
        co = v.co

        if co.z >= 0.900 or (co.z >= 0.875 and co.y < -0.10):
            weights[idx] = {"head": 1.0}
            continue

        if idx in arm_l_verts:
            weights[idx] = capsule_weights(co, ["upper_arm.L", "forearm.L", "hand.L"], falloff=0.042)
            continue

        if idx in arm_r_verts:
            weights[idx] = capsule_weights(co, ["upper_arm.R", "forearm.R", "hand.R"], falloff=0.042)
            continue

        if idx in leg_l_verts:
            weights[idx] = capsule_weights(co, ["thigh.L", "shin.L", "foot.L", "toe.L"], falloff=0.050)
            continue

        if idx in leg_r_verts:
            weights[idx] = capsule_weights(co, ["thigh.R", "shin.R", "foot.R", "toe.R"], falloff=0.050)
            continue

        if co.z >= 0.672 and abs(co.x) > 0.135:
            side = "L" if co.x > 0 else "R"
            weights[idx] = capsule_weights(co, ["chest", f"clavicle.{side}", f"upper_arm.{side}"], falloff=0.065)
        elif co.z >= 0.640:
            allowed = ["hips", "spine", "chest", "neck", "head"]
            if co.x > 0.04:
                allowed.append("clavicle.L")
            elif co.x < -0.04:
                allowed.append("clavicle.R")
            weights[idx] = capsule_weights(co, allowed, falloff=0.065)
        elif co.z >= 0.490:
            allowed = ["hips", "spine"]
            if co.z < 0.54:
                if co.x > 0.03:
                    allowed.append("thigh.L")
                elif co.x < -0.03:
                    allowed.append("thigh.R")
            weights[idx] = capsule_weights(co, allowed, falloff=0.065)
        else:
            allowed = ["hips"]
            if co.x > 0.01:
                allowed.append("thigh.L")
            if co.x < -0.01:
                allowed.append("thigh.R")
            weights[idx] = capsule_weights(co, allowed, falloff=0.055)

    protected_head = {v.index for v in mesh_obj.data.vertices if v.co.z >= 0.900 or (v.co.z >= 0.875 and v.co.y < -0.10)}
    for _ in range(4):
        new_weights = [dict(w) for w in weights]
        for idx in range(len(weights)):
            if idx in protected_head:
                continue
            nbrs = neighbors.get(idx, [])
            if not nbrs:
                continue
            in_arm_l = idx in arm_l_verts
            in_arm_r = idx in arm_r_verts
            in_leg_l = idx in leg_l_verts
            in_leg_r = idx in leg_r_verts
            acc = {}
            for bn, w in weights[idx].items():
                acc[bn] = acc.get(bn, 0.0) + w * 0.55
            valid_nbrs = 0
            for nidx in nbrs:
                if (nidx in arm_l_verts) != in_arm_l or (nidx in arm_r_verts) != in_arm_r:
                    continue
                if (nidx in leg_l_verts) != in_leg_l or (nidx in leg_r_verts) != in_leg_r:
                    continue
                if nidx in protected_head:
                    continue
                valid_nbrs += 1
            if valid_nbrs > 0:
                nw_share = 0.45 / valid_nbrs
                for nidx in nbrs:
                    if (nidx in arm_l_verts) != in_arm_l or (nidx in arm_r_verts) != in_arm_r:
                        continue
                    if (nidx in leg_l_verts) != in_leg_l or (nidx in leg_r_verts) != in_leg_r:
                        continue
                    if nidx in protected_head:
                        continue
                    for bn, w in weights[nidx].items():
                        acc[bn] = acc.get(bn, 0.0) + w * nw_share
                tot = sum(acc.values())
                if tot > 1e-6:
                    new_weights[idx] = {k: val / tot for k, val in acc.items() if val / tot > 0.005}
        weights = new_weights

    for idx, wmap in enumerate(weights):
        top4 = sorted(wmap.items(), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(val for _, val in top4) or 1.0
        for bn, val in top4:
            vg_map[bn].add([idx], val / tot, 'REPLACE')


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

    # 1. Idle (criança viva e curiosa: troca de peso, respiração, braços relaxados, cabeça atenta)
    act_idle = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act_idle
    idle_keys = [
        (1,  0.000,  0.00,  0.02,  0.00,  0.00, -0.18),
        (19, 0.012,  0.03,  0.04,  0.05,  0.07, -0.24),
        (37, 0.000,  0.00,  0.01,  0.00,  0.00, -0.18),
        (55, -0.012, -0.03, 0.04, -0.05, -0.07, -0.24),
        (73, 0.000,  0.00,  0.02,  0.00,  0.00, -0.18),
    ]
    for f, sway_x, hip_ry, chest_rx, head_rz, head_ry, arm_bend in idle_keys:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (sway_x, -abs(sway_x) * 0.4, 0)
        rotate_world("hips", ry=hip_ry)
        rotate_world("spine", rx=0.03)
        rotate_world("chest", rx=chest_rx, ry=-hip_ry * 0.6)
        rotate_world("head", rx=-0.03, rz=head_rz, ry=head_ry)
        rotate_world("upper_arm.L", rx=-0.04 + sway_x * 2.5, ry=-0.05)
        rotate_world("forearm.L", rx=arm_bend)
        rotate_world("upper_arm.R", rx=-0.04 - sway_x * 2.5, ry=0.05)
        rotate_world("forearm.R", rx=arm_bend)
        key_all(f)
    push_action("Idle", 1)

    # 2. Run (corrida infantil natural: joelhos altos, cotovelos bombeando, leve bounce)
    act_run = bpy.data.actions.new("Run")
    arm_obj.animation_data.action = act_run
    for f, phase in [(1, 0.0), (5, math.pi * 0.33), (9, math.pi * 0.67), (13, math.pi), (17, math.pi * 1.33), (21, math.pi * 1.67), (25, math.pi * 2.0)]:
        reset_pose()
        s = math.sin(phase)
        bounce_z = abs(s) * 0.068 - 0.012
        arm_obj.pose.bones["hips"].location = (s * 0.012, bounce_z, 0)
        rotate_world("hips", rz=s * 0.12, ry=s * 0.05)
        rotate_world("spine", rx=0.16, rz=-s * 0.10)
        rotate_world("chest", rx=0.08, rz=-s * 0.16)
        rotate_world("head", rx=-0.18, ry=-0.06, rz=s * 0.08)

        rotate_world("thigh.L", rx=-s * 0.74 - 0.08, ry=-0.04)
        rotate_world("shin.L", rx=0.22 + max(0.0, -s) * 1.08 + max(0.0, s) * 0.24)
        rotate_world("foot.L", rx=max(0.0, s) * 0.28 - max(0.0, -s) * 0.28)
        rotate_world("toe.L", rx=max(0.0, s) * 0.35)

        rotate_world("thigh.R", rx=s * 0.74 - 0.08, ry=0.04)
        rotate_world("shin.R", rx=0.22 + max(0.0, s) * 1.08 + max(0.0, -s) * 0.24)
        rotate_world("foot.R", rx=max(0.0, -s) * 0.28 - max(0.0, s) * 0.28)
        rotate_world("toe.R", rx=max(0.0, -s) * 0.35)

        rotate_world("clavicle.L", ry=-s * 0.06)
        rotate_world("upper_arm.L", rx=s * 0.68 - 0.08, ry=-0.12)
        rotate_world("forearm.L", rx=-1.18 - max(0.0, -s) * 0.32)
        rotate_world("hand.L", rx=-0.12)

        rotate_world("clavicle.R", ry=-s * 0.06)
        rotate_world("upper_arm.R", rx=-s * 0.68 - 0.08, ry=0.12)
        rotate_world("forearm.R", rx=-1.18 - max(0.0, s) * 0.32)
        rotate_world("hand.R", rx=-0.12)
        key_all(f)
    push_action("Run", 40)

    # 3. Jump (impulso -> salto alegre infantil com braços erguidos e joelhos dobrados -> aterrissagem)
    act_jump = bpy.data.actions.new("Jump")
    arm_obj.animation_data.action = act_jump
    jump_poses = [
        (1,  -0.05,  0.18, -0.12, -0.45, 0.72, -0.35, 0.65,  0.20, -0.35,  0.20, 0.35, -0.75),
        (6,   0.04,  0.02, -0.15, -0.92, 1.32,  0.26, 0.72, -0.75, -1.25, -0.55, 1.25, -0.48),
        (14,  0.06, -0.06, -0.18, -0.88, 1.28,  0.18, 0.85, -0.70, -1.48, -0.70, 1.48, -0.38),
        (24,  0.00,  0.10, -0.12, -0.52, 0.68, -0.18, 0.52, -0.25, -0.80, -0.25, 0.80, -0.60),
    ]
    for f, hz, srx, hrx, thL, shL, thR, shR, alx, aly, arx, ary, frx in jump_poses:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, hz, 0)
        rotate_world("spine", rx=srx)
        rotate_world("head", rx=hrx, ry=-0.05)
        rotate_world("thigh.L", rx=thL)
        rotate_world("shin.L", rx=shL)
        rotate_world("foot.L", rx=-0.25)
        rotate_world("thigh.R", rx=thR)
        rotate_world("shin.R", rx=shR)
        rotate_world("foot.R", rx=0.20)
        rotate_world("clavicle.L", ry=-0.12)
        rotate_world("upper_arm.L", rx=alx, ry=aly)
        rotate_world("forearm.L", rx=frx)
        rotate_world("clavicle.R", ry=0.12)
        rotate_world("upper_arm.R", rx=arx, ry=ary)
        rotate_world("forearm.R", rx=frx)
        key_all(f)
    push_action("Jump", 80)

    # 4. Slide (escorregao atletico baixo na terra: perna direita estendida a frente, tronco reclinado, sem enterrar na terra)
    act_slide = bpy.data.actions.new("Slide")
    arm_obj.animation_data.action = act_slide
    slide_poses = [
        # f,   dy,    fwd,   hpx,   hpy,   hpz,   sprx,  chrx,  chry,  nkrx,  hdrx,  hdrz,  thRx,  shRx,  ftRx,  thLx,  thLy,  shLx,  ftLx,  alx,   aly,   flx,   arx,   ary,   frx
        (1,  -0.10, 0.00, -0.26,  0.06, -0.06, -0.08, -0.08,  0.00,  0.10,  0.26,  0.00, -0.90,  0.22, -0.20, -0.78, -0.16,  1.15,  0.20, -0.25, -0.50, -0.82,  0.25,  0.40, -0.60),
        (4,  -0.17, 0.04, -0.78,  0.14, -0.16, -0.22, -0.20, -0.08,  0.28,  0.76,  0.08, -1.24,  0.16, -0.35, -1.04, -0.30,  1.42,  0.30, -0.44, -0.78, -0.76,  0.42,  0.46, -0.36),
        (19, -0.17, 0.04, -0.80,  0.15, -0.16, -0.22, -0.20, -0.08,  0.28,  0.78,  0.08, -1.26,  0.16, -0.35, -1.04, -0.30,  1.42,  0.30, -0.46, -0.80, -0.74,  0.44,  0.48, -0.36),
        (25, -0.10, 0.00, -0.26,  0.06, -0.06, -0.08, -0.08,  0.00,  0.10,  0.26,  0.00, -0.90,  0.22, -0.20, -0.78, -0.16,  1.15,  0.20, -0.25, -0.50, -0.82,  0.25,  0.40, -0.60),
    ]
    for (f, dy, fwd, hpx, hpy, hpz, sprx, chrx, chry, nkrx, hdrx, hdrz,
         thRx, shRx, ftRx, thLx, thLy, shLx, ftLx, alx, aly, flx, arx, ary, frx) in slide_poses:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, dy, fwd)
        rotate_world("hips", rx=hpx, ry=hpy, rz=hpz)
        rotate_world("spine", rx=sprx)
        rotate_world("chest", rx=chrx, ry=chry)
        rotate_world("neck", rx=nkrx)
        rotate_world("head", rx=hdrx, ry=-0.04, rz=hdrz)
        rotate_world("thigh.R", rx=thRx, ry=0.06)
        rotate_world("shin.R", rx=shRx)
        rotate_world("foot.R", rx=ftRx)
        rotate_world("toe.R", rx=-0.15)
        rotate_world("thigh.L", rx=thLx, ry=thLy)
        rotate_world("shin.L", rx=shLx)
        rotate_world("foot.L", rx=ftLx)
        rotate_world("clavicle.L", ry=-0.08)
        rotate_world("upper_arm.L", rx=alx, ry=aly)
        rotate_world("forearm.L", rx=flx)
        rotate_world("clavicle.R", ry=0.08)
        rotate_world("upper_arm.R", rx=arx, ry=ary)
        rotate_world("forearm.R", rx=frx)
        key_all(f)
    push_action("Slide", 120)

    # 5. Fall (susto e tropeço sentado/apoiado sem afundar no chao)
    act_fall = bpy.data.actions.new("Fall")
    arm_obj.animation_data.action = act_fall
    fall_poses = [
        (1,  0.00, -0.10, -0.24, -0.30, 0.50,  0.20, 0.30, -0.60, -1.20, -0.60, 1.20),
        (8, -0.12,  0.42, -0.25, -0.55, 0.85,  0.15, 0.55, -0.45, -0.95, -0.45, 0.95),
        (18, -0.16, 0.62, -0.32, -0.52, 0.92,  0.05, 0.62, -0.62, -0.75, -0.62, 0.75),
        (28, -0.16, 0.60, -0.28, -0.52, 0.92,  0.05, 0.62, -0.62, -0.75, -0.62, 0.75),
    ]
    for f, dz, hpx, hdrx, thL, shL, thR, shR, alx, aly, arx, ary in fall_poses:
        reset_pose()
        arm_obj.pose.bones["hips"].location = (0, dz, 0)
        rotate_world("hips", rx=hpx)
        rotate_world("head", rx=hdrx)
        rotate_world("thigh.L", rx=thL)
        rotate_world("shin.L", rx=shL)
        rotate_world("thigh.R", rx=thR)
        rotate_world("shin.R", rx=shR)
        rotate_world("clavicle.L", ry=-0.10)
        rotate_world("upper_arm.L", rx=alx, ry=aly)
        rotate_world("forearm.L", rx=-0.45)
        rotate_world("clavicle.R", ry=0.10)
        rotate_world("upper_arm.R", rx=arx, ry=ary)
        rotate_world("forearm.R", rx=-0.45)
        key_all(f)
    push_action("Fall", 160)

    reset_pose()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.scene.frame_set(1)


def enforce_ground_clearance(mesh_obj, arm_obj, min_clearance=0.003):
    """Garante matematicamente que NENHUM vertice do Lulinha afunde abaixo do chao (z < 0) em nenhuma animacao."""
    dg = bpy.context.evaluated_depsgraph_get()
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True

    prev_active = bpy.context.view_layer.objects.active
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='POSE')

    for tr in arm_obj.animation_data.nla_tracks:
        action = tr.strips[0].action if tr.strips else None
        if not action:
            continue
        arm_obj.animation_data.action = action
        f0, f1 = [int(x) for x in action.frame_range]

        # Pass 1: ajusta nos frames espacados; Pass 2: garante 100% dos frames intermediarios >= min_clearance
        for frames_to_check in (list(range(f0, f1 + 1, 3)), list(range(f0, f1 + 1))):
            for f in frames_to_check:
                bpy.context.scene.frame_set(f)
                bpy.context.view_layer.update()
                bm_eval = bmesh.new()
                bm_eval.from_object(mesh_obj, dg)
                min_z = min((mesh_obj.matrix_world @ v.co).z for v in bm_eval.verts)
                bm_eval.free()
                if min_z < min_clearance:
                    pb_hips = arm_obj.pose.bones["hips"]
                    pb_hips.location[1] += (min_clearance - min_z)
                    pb_hips.keyframe_insert(data_path="location", frame=f)

        worst_z = 999.0
        peak_z = -999.0
        for f in range(f0, f1 + 1):
            bpy.context.scene.frame_set(f)
            bpy.context.view_layer.update()
            bm_eval = bmesh.new()
            bm_eval.from_object(mesh_obj, dg)
            zs = [(mesh_obj.matrix_world @ v.co).z for v in bm_eval.verts]
            bm_eval.free()
            worst_z = min(worst_z, min(zs))
            peak_z = max(peak_z, max(zs))
        print(f"CLAMPED {action.name:6s}: min_z={worst_z:+.4f}m, max_z={peak_z:.4f}m")

    bpy.ops.object.mode_set(mode='OBJECT')
    if prev_active:
        bpy.context.view_layer.objects.active = prev_active
    arm_obj.animation_data.action = None
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    bpy.context.scene.frame_set(1)


def main():
    t_start = time.time()
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=INPUT_PATH)

    mesh_obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    mesh_obj.name = "LulinhaMesh"
    mesh_obj.data.name = "LulinhaMeshData"

    normalize_weld_decimate(mesh_obj)
    arm_landmarks = separate_and_rebuild_arms(mesh_obj)
    add_facial_shape_keys(mesh_obj)
    optimize_textures_for_mobile()

    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.shade_smooth()

    arm_obj = create_armature(arm_landmarks)
    assign_weights_capsule_smooth(mesh_obj, arm_obj, arm_landmarks)
    create_animations(arm_obj)
    enforce_ground_clearance(mesh_obj, arm_obj, min_clearance=0.003)

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format='GLB',
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
        export_skins=True,
        export_apply=False,
    )
    size_mb = os.path.getsize(OUTPUT_PATH) / (1024.0 * 1024.0)
    print(f"GLB final do Lulinha exportado em {OUTPUT_PATH} ({size_mb:.2f} MB) em {time.time() - t_start:.1f}s")


if __name__ == "__main__":
    main()

