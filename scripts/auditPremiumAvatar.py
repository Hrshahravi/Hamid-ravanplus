import bpy
import json
import os
import sys


def textures_dir():
    args = sys.argv
    return args[args.index('--') + 1] if '--' in args else '/tmp/rocketbox/Business_Female_01'


root = textures_dir()
fbx = os.path.join(root, 'Export', 'Business_Female_01_facial.fbx')

bpy.ops.wm.read_factory_settings(use_empty=True)
try:
    bpy.ops.import_scene.fbx(
        directory=os.path.dirname(fbx),
        files=[{'name': os.path.basename(fbx)}],
        use_anim=True,
        ignore_leaf_bones=False,
        automatic_bone_orientation=False,
    )
except Exception as error:  # noqa: BLE001
    print('FBX import attempt failed', error)
    raise
bpy.context.view_layer.update()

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

report = {
    'source': {
        'model': 'Microsoft Rocketbox — Business_Female_01',
        'repo': 'https://github.com/microsoft/Microsoft-Rocketbox',
        'fbx': fbx,
        'license': 'MIT — https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE',
    },
    'objects': [],
    'armatures': [],
    'materials': [],
    'images': [],
    'actions': [],
}

for obj in bpy.data.objects:
    entry = {
        'name': obj.name,
        'type': obj.type,
        'parent': obj.parent.name if obj.parent else None,
        'dimensions': [round(value, 4) for value in obj.dimensions],
        'location': [round(value, 4) for value in obj.location],
    }
    if obj.type == 'MESH':
        entry['vertices'] = len(obj.data.vertices)
        entry['polygons'] = len(obj.data.polygons)
        entry['materials'] = [slot.material.name if slot.material else None for slot in obj.material_slots]
        if obj.data.shape_keys:
            entry['shape_keys'] = [
                key.name for key in obj.data.shape_keys.key_blocks
            ]
        else:
            entry['shape_keys'] = []
        entry['modifiers'] = [modifier.type for modifier in obj.modifiers]
    report['objects'].append(entry)
    if obj.type == 'ARMATURE':
        report['armatures'].append({
            'object': obj.name,
            'bones': [bone.name for bone in obj.data.bones],
            'bone_count': len(obj.data.bones),
        })

for material in bpy.data.materials:
    nodes = []
    images = []
    if material.use_nodes and material.node_tree:
        for node in material.node_tree.nodes:
            nodes.append({'name': node.name, 'type': node.type})
            if node.type == 'TEX_IMAGE' and node.image:
                images.append(node.image.name)
        principled = next(
            (node for node in material.node_tree.nodes if node.type == 'BSDF_PRINCIPLED'),
            None,
        )
        inputs = {}
        if principled:
            for socket in principled.inputs:
                if socket.name in ('Base Color', 'Metallic', 'Roughness', 'Alpha', 'Normal', 'Specular IOR Level', 'Specular'):
                    inputs[socket.name] = [
                        round(socket.default_value, 4)
                        if isinstance(socket.default_value, float)
                        else list(socket.default_value)
                        if hasattr(socket.default_value, '__len__')
                        else str(socket.default_value)
                    ]  # noqa: E501
            inputs['linked'] = [
                socket.name
                for socket in principled.inputs
                if socket.is_linked
            ]
    else:
        images = []
        inputs = {}
    report['materials'].append({
        'name': material.name,
        'nodes': nodes,
        'images': images,
        'principled': inputs,
        'blend_method': getattr(material, 'blend_method', None),
    })

for image in bpy.data.images:
    report['images'].append({
        'name': image.name,
        'filepath': image.filepath,
        'size': list(image.size),
        'has_data': image.has_data,
        'channels': image.channels,
        'alpha_mode': image.alpha_mode,
    })

for action in bpy.data.actions:
    report['actions'].append({
        'name': action.name,
        'frame_range': list(action.frame_range),
        'fcurves': len(action.fcurves),
    })

os.makedirs(os.path.join(os.getcwd(), 'docs'), exist_ok=True)
with open(os.path.join(os.getcwd(), 'docs', 'premium-avatar-audit.json'), 'w', encoding='utf-8') as handle:
    json.dump(report, handle, ensure_ascii=False, indent=2)

print('=== PREMIUM AVATAR AUDIT ===')
print('objects', len(report['objects']), 'armatures', len(report['armatures']))
print('materials', len(report['materials']), 'images', len(report['images']), 'actions', len(report['actions']))
for armature in report['armatures']:
    print('armature', armature['object'], 'bones', armature['bone_count'])
    print('bone names', ', '.join(armature['bones']))
for obj in report['objects']:
    if obj['type'] == 'MESH':
        print(
            'mesh', obj['name'], 'verts', obj.get('vertices'), 'polys', obj.get('polygons'),
            'shape keys', len(obj.get('shape_keys', [])),
        )
        print('  keys', ', '.join(obj.get('shape_keys', [])))
        print('  materials', obj.get('materials'))
for material in report['materials']:
    print('material', material['name'], 'nodes', [n['type'] for n in material['nodes']], 'images', material['images'])
for image in report['images']:
    print('image', image['name'], image['size'], image['filepath'], 'data', image['has_data'])
for action in report['actions']:
    print('action', action['name'], action['frame_range'], 'fcurves', action['fcurves'])
