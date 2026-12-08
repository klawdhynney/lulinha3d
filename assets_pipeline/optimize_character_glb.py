import bpy
import sys
import os
from mathutils import Vector

"""
Script de otimização no Blender 5.3 para qualquer modelo 3D (.glb/.gltf/.fbx/.obj)
gerado a partir da referência oficial do Lulinha:
- Normaliza a altura para ~1.60m com os pés apoiados em Z = 0.
- Reduz polígonos excedentes (Decimate) para manter desempenho mobile (~10k-15k tris).
- Compacta texturas e exporta para C:\\IA\\RUN3D\\public\\models\\lulinha.glb.

Uso:
blender --background --python optimize_character_glb.py -- "C:\\caminho\\modelo_entrada.glb"
"""

OUTPUT_PATH = r"C:\IA\RUN3D\public\models\lulinha.glb"
TARGET_HEIGHT = 1.60
MAX_TRIS_PER_MESH = 12000


def main():
    argv = sys.argv
    if "--" not in argv or len(argv) <= argv.index("--") + 1:
        print("Uso: blender --background --python optimize_character_glb.py -- <arquivo_entrada>")
        sys.exit(1)

    input_path = argv[argv.index("--") + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)

    ext = os.path.splitext(input_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=input_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=input_path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=input_path)
    else:
        raise ValueError(f"Formato não suportado: {ext}")

    bpy.context.view_layer.update()

    # Otimiza polígonos apenas se a malha for muito pesada para celular
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            obj.data.calc_loop_triangles()
            tris = len(obj.data.loop_triangles)
            if tris > MAX_TRIS_PER_MESH:
                ratio = MAX_TRIS_PER_MESH / float(tris)
                mod = obj.modifiers.new(name="MobileDecimate", type='DECIMATE')
                mod.ratio = max(0.15, min(1.0, ratio))
                bpy.context.view_layer.objects.active = obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
                print(f"Otimizado {obj.name}: {tris} -> {int(tris * mod.ratio)} tris")

    # Calcula bounding box atual para centralizar e apoiar pés em Z=0
    bpy.context.view_layer.update()
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                min_v.x = min(min_v.x, wc.x)
                min_v.y = min(min_v.y, wc.y)
                min_v.z = min(min_v.z, wc.z)
                max_v.x = max(max_v.x, wc.x)
                max_v.y = max(max_v.y, wc.y)
                max_v.z = max(max_v.z, wc.z)

    height = max(0.001, max_v.z - min_v.z)
    scale_factor = TARGET_HEIGHT / height
    cx = (min_v.x + max_v.x) * 0.5
    cy = (min_v.y + max_v.y) * 0.5

    roots = [o for o in bpy.data.objects if o.parent is None]
    for r in roots:
        r.scale = (r.scale.x * scale_factor, r.scale.y * scale_factor, r.scale.z * scale_factor)
        r.location = (
            (r.location.x - cx) * scale_factor,
            (r.location.y - cy) * scale_factor,
            (r.location.z - min_v.z) * scale_factor,
        )

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUTPUT_PATH,
        export_format='GLB',
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
    )
    print(f"Asset mobile exportado em: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()

