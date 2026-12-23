import bpy
import json
import os
import sys
from mathutils import Matrix, Vector

args = sys.argv
root = args[args.index('--') + 1] if '--' in args else '/tmp/rocketbox/Business_Female_01'
fbx = os.path.join(root, 'Export', 'Business_Female_01_facial.fbx')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(
    filepath=fbx,
    use_anim=True,
    ignore_leaf_bones=False,
    automatic_bone_orientation=False,
)
bpy.context.view_layer.update()

armature = next((obj for obj in bpy.data.objects if obj.type == 'ARMATURE'), None)
meshes = [obj for obj in bpy.data.objects if obj.type == 'MESH']
if armature is None or not meshes:
    raise RuntimeError('The FBX did not contain the armature and mesh')

# The FBX carries the author's Windows texture paths. Point each image at the
# downloaded Rocketbox textures before anything is exported.
texture_dir = os.path.join(root, 'Textures')
for image in bpy.data.images:
    name = os.path.basename(image.filepath.replace('\\', '/'))
    candidate = os.path.join(texture_dir, name)
    if os.path.isfile(candidate):
        image.filepath = candidate
        try:
            image.reload()
        except Exception as error:  # noqa: BLE001
            print('image reload failed', image.name, error)

# No stale action pose: the app drives the face and the room poses itself.
if armature.animation_data:
    armature.animation_data_clear()
if armature.data:
    armature.data.pose_position = 'REST'
for mesh_obj in meshes:
    if mesh_obj.animation_data:
        mesh_obj.animation_data_clear()

# Keep the ARKit facial set (52) and the five Persian viseme shapes.
keep_names = {
    'AA_VI_10_aa',
    'AA_VI_11_E',
    'AA_VI_12_I',
    'AA_VI_13_O',
    'AA_VI_14_U',
}
for key in meshes[0].data.shape_keys.key_blocks if meshes[0].data.shape_keys else []:
    if key.name.startswith('AK_'):
        keep_names.add(key.name)

for mesh_obj in meshes:
    shape_keys = mesh_obj.data.shape_keys
    if not shape_keys:
        continue
    for key in list(shape_keys.key_blocks):
        if key.name != 'Basis' and key.name not in keep_names:
            mesh_obj.shape_key_remove(key)

# PBR materials: opaque skin with its colour and normal maps; hair and
# eyelashes keep their alpha cut-out and double-sided cards.
for material in bpy.data.materials:
    material.use_nodes = True
    material.use_backface_culling = material.name != 'f014_opacity'
    if material.name in ('f014_body', 'f014_head'):
        material.blend_method = 'OPAQUE'
    elif material.name == 'f014_opacity':
        material.blend_method = 'CLIP'
        if hasattr(material, 'alpha_threshold'):
            material.alpha_threshold = 0.5
    tree = material.node_tree
    if not tree:
        continue
    principled = next(
        (node for node in tree.nodes if node.type == 'BSDF_PRINCIPLED'),
        None,
    )
    if principled:
        principled.inputs['Metallic'].default_value = 0.0
        principled.inputs['Roughness'].default_value = (
            0.48 if material.name == 'f014_opacity' else 0.58
        )
    for node in tree.nodes:
        if node.type == 'TEX_IMAGE' and node.image:
            if 'normal' in node.image.name.lower() or 'normal' in node.image.filepath.lower():
                node.image.colorspace_settings.name = 'Non-Color'
            else:
                node.image.colorspace_settings.name = 'sRGB'

armature['model'] = 'Microsoft Rocketbox Business_Female_01'
armature['source'] = 'https://github.com/microsoft/Microsoft-Rocketbox'
armature['license'] = 'MIT'
armature['license_url'] = 'https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE'
armature['facial_blendshapes'] = 'ARKit 52 + 5 Persian visemes'
armature['built_by'] = 'scripts/buildPremiumAvatar.py'


def world_bounds(obj):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    matrix = evaluated.matrix_world
    minimum = [float('inf')] * 3
    maximum = [float('-inf')] * 3
    for vertex in mesh.vertices:
        point = matrix @ vertex.co
        for axis in range(3):
            minimum[axis] = min(minimum[axis], point[axis])
            maximum[axis] = max(maximum[axis], point[axis])
    evaluated.to_mesh_clear()
    return minimum, maximum


minimum = [float('inf')] * 3
maximum = [float('-inf')] * 3
for mesh_obj in meshes:
    mesh_min, mesh_max = world_bounds(mesh_obj)
    for axis in range(3):
        minimum[axis] = min(minimum[axis], mesh_min[axis])
        maximum[axis] = max(maximum[axis], mesh_max[axis])

height = maximum[2] - minimum[2]
width = maximum[0] - minimum[0]
depth = maximum[1] - minimum[1]
if height <= 0.01:
    raise RuntimeError(f'Unexpected model height {height}')

# Normalize to the 1.70 m adult height, feet on the floor, centred in X/Y.
scale = 1.70 / height
center_x = (minimum[0] + maximum[0]) / 2
center_y = (minimum[1] + maximum[1]) / 2
normalize = (
    Matrix.Translation((-center_x * scale, -center_y * scale, -minimum[2] * scale))
    @ Matrix.Scale(scale, 4)
)
armature.matrix_world = normalize @ armature.matrix_world
bpy.context.view_layer.update()

minimum_after = [float('inf')] * 3
maximum_after = [float('-inf')] * 3
for mesh_obj in meshes:
    mesh_min, mesh_max = world_bounds(mesh_obj)
    for axis in range(3):
        minimum_after[axis] = min(minimum_after[axis], mesh_min[axis])
        maximum_after[axis] = max(maximum_after[axis], mesh_max[axis])

out = os.path.join('/tmp', 'premium-avatar-raw.glb')
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_apply=False,
    export_animations=False,
    export_skins=True,
    export_morph=True,
    export_morph_normal=False,
    export_morph_tangent=False,
    export_yup=True,
    export_extras=True,
    export_cameras=False,
    export_lights=False,
)

shape_keys = (
    [key.name for key in meshes[0].data.shape_keys.key_blocks]
    if meshes[0].data.shape_keys
    else []
)
report = {
    'source': 'Microsoft Rocketbox Business_Female_01 (Business_Female_01_facial.fbx)',
    'license': 'MIT',
    'raw_file': out,
    'raw_bytes': os.path.getsize(out),
    'world_bounds_before': {'min': minimum, 'max': maximum, 'size': [width, depth, height]},
    'world_bounds_after': {
        'min': minimum_after,
        'max': maximum_after,
        'size': [
            maximum_after[0] - minimum_after[0],
            maximum_after[1] - minimum_after[1],
            maximum_after[2] - minimum_after[2],
        ],
    },
    'scale_applied': scale,
    'bones': [bone.name for bone in armature.data.bones],
    'bone_count': len(armature.data.bones),
    'vertices': sum(len(obj.data.vertices) for obj in meshes),
    'polygons': sum(len(obj.data.polygons) for obj in meshes),
    'shape_keys': shape_keys,
    'materials': [material.name for material in bpy.data.materials],
    'images': [
        {
            'name': image.name,
            'size': list(image.size),
            'has_data': image.has_data,
            'filepath': image.filepath,
        }
        for image in bpy.data.images
    ],
}
with open(os.path.join(os.getcwd(), 'docs', 'premium-avatar-build-report.json'), 'w', encoding='utf-8') as handle:
    json.dump(report, handle, ensure_ascii=False, indent=2)

print('=== PREMIUM BUILD ===')
print('raw bytes', report['raw_bytes'])
print('bounds before', report['world_bounds_before'])
print('bounds after', report['world_bounds_after'])
print('bones', report['bone_count'])
print('vertices', report['vertices'], 'polygons', report['polygons'])
print('shape keys', len(shape_keys), ', '.join(shape_keys))
print('materials', report['materials'])
print('images', [(image['name'], image['size']) for image in report['images']])
