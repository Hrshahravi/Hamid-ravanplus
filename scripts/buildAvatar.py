"""
Build the RavanPlus psychologist avatar.

The base body is the CC0 "Realistic Young Woman" from mint.gg (see
src/avatar/base/SOURCE.md). This script does not reuse the old Mixamo woman:
it builds a new GLB with its own armature, skin weights, facial blendshapes,
a clinic badge and embedded textures, then renders inspection pictures.

Run with:
    blender --background --python scripts/buildAvatar.py
"""

import math
import os

import bpy
from mathutils import Vector

ROOT = os.getcwd()
BASE = os.path.join(ROOT, 'src', 'avatar', 'base', 'realistic-young-woman.glb')
OUT = os.path.join(ROOT, 'public', 'models', 'ravanplus-psychologist.glb')
REPORT = os.path.join(ROOT, 'docs', 'avatar-build-report.txt')
PREVIEW_FRONT = os.path.join(ROOT, 'docs', 'avatar-preview-front.png')
PREVIEW_PORTRAIT = os.path.join(ROOT, 'docs', 'avatar-preview-portrait.png')
PREVIEW_BLINK = os.path.join(ROOT, 'docs', 'avatar-preview-blink.png')
PREVIEW_SPEAKING = os.path.join(ROOT, 'docs', 'avatar-preview-speaking.png')

HEIGHT = 1.68


def log(message):
    print(f'[ravanplus-avatar] {message}', flush=True)


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def bounds(points):
    xs = [p.x for p in points]
    ys = [p.y for p in points]
    zs = [p.z for p in points]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BASE)

meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
if not meshes:
    raise RuntimeError('The base GLB has no mesh')

bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.object
body.name = 'RavanPlusPsychologist'
body.data.name = 'RavanPlusPsychologistMesh'

bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
coords = [v.co.copy() for v in body.data.vertices]
min_x, max_x, min_y, max_y, min_z, max_z = bounds(coords)
scale = HEIGHT / (max_z - min_z)
body.scale = (scale, scale, scale)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

coords = [v.co.copy() for v in body.data.vertices]
min_x, max_x, min_y, max_y, min_z, max_z = bounds(coords)
body.location.x -= (min_x + max_x) / 2
body.location.y -= (min_y + max_y) / 2
body.location.z -= min_z
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

coords = [v.co.copy() for v in body.data.vertices]
min_x, max_x, min_y, max_y, min_z, max_z = bounds(coords)
H = max_z - min_z
front = min_y
log(f'body bounds {min_x:.3f}..{max_x:.3f}, {min_y:.3f}..{max_y:.3f}, {min_z:.3f}..{max_z:.3f}')

bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
rig = bpy.context.object
rig.name = 'RavanPlusRig'
rig.data.name = 'RavanPlusSkeleton'
eb = rig.data.edit_bones
for bone in list(eb):
    eb.remove(bone)


def add_bone(name, head, tail, parent=None, connected=False, deform=True):
    bone = eb.new(name)
    bone.head = head
    bone.tail = tail
    bone.use_deform = deform
    if parent is not None:
        bone.parent = parent
        bone.use_connect = connected
    return bone


root = add_bone('root', (0, 0, 0), (0, 0, 0.10 * H), deform=False)
hips = add_bone('hips', (0, 0, 0.50 * H), (0, 0, 0.58 * H), root)
spine = add_bone('spine', (0, 0, 0.58 * H), (0, 0, 0.70 * H), hips, connected=True)
chest = add_bone('chest', (0, 0, 0.70 * H), (0, 0, 0.82 * H), spine, connected=True)
neck = add_bone('neck', (0, 0, 0.82 * H), (0, 0, 0.88 * H), chest, connected=True)
head_bone = add_bone('head', (0, 0, 0.88 * H), (0, 0, 0.995 * H), neck, connected=True)
add_bone('jaw', (0, -0.02 * H, 0.86 * H), (0, -0.06 * H, 0.85 * H), head_bone)

eye_z = 0.913 * H
eye_dx = 0.017 * H
for side, sign in (('L', -1), ('R', 1)):
    add_bone(
        f'eye.{side}',
        (sign * eye_dx, front + 0.04 * H, eye_z),
        (sign * eye_dx, front + 0.08 * H, eye_z),
        head_bone,
    )

shoulder_z = 0.79 * H
elbow_z = 0.63 * H
wrist_z = 0.50 * H
hand_z = 0.44 * H
shoulder_x = 0.105 * H
for side, sign in (('L', -1), ('R', 1)):
    shoulder = add_bone(
        f'shoulder.{side}',
        (sign * 0.035 * H, 0, shoulder_z),
        (sign * shoulder_x, 0, shoulder_z),
        chest,
    )
    upper = add_bone(
        f'upper_arm.{side}',
        (sign * shoulder_x, 0, shoulder_z),
        (sign * shoulder_x * 1.12, 0, elbow_z),
        shoulder,
        connected=True,
    )
    fore = add_bone(
        f'forearm.{side}',
        (sign * shoulder_x * 1.12, 0, elbow_z),
        (sign * shoulder_x * 1.02, -0.02 * H, wrist_z),
        upper,
        connected=True,
    )
    add_bone(
        f'hand.{side}',
        (sign * shoulder_x * 1.02, -0.02 * H, wrist_z),
        (sign * shoulder_x * 0.96, -0.04 * H, hand_z),
        fore,
        connected=True,
    )

hip_x = 0.045 * H
knee_z = 0.28 * H
ankle_z = 0.06 * H
for side, sign in (('L', -1), ('R', 1)):
    thigh = add_bone(
        f'thigh.{side}',
        (sign * hip_x, 0, 0.52 * H),
        (sign * hip_x * 1.08, 0, knee_z),
        hips,
    )
    shin = add_bone(
        f'shin.{side}',
        (sign * hip_x * 1.08, 0, knee_z),
        (sign * hip_x, 0, ankle_z),
        thigh,
        connected=True,
    )
    add_bone(
        f'foot.{side}',
        (sign * hip_x, 0, ankle_z),
        (sign * hip_x, -0.08 * H, 0.02 * H),
        shin,
        connected=True,
    )

bpy.ops.object.mode_set(mode='OBJECT')

# The visitor's hands are not posed into fists, so auto weights are enough.
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')

# Make sure the top of the head follows its own bone, without taking the
# lower face away from the jaw that auto weights gave it.
head_group = body.vertex_groups.get('head') or body.vertex_groups.new(name='head')
head_indices = [v.index for v in body.data.vertices if v.co.z > 0.935 * H]
for index in head_indices:
    head_group.add([index], 1.0, 'REPLACE')

bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body

# Facial blendshapes. The front of the imported character is -Y.
basis = body.shape_key_add(name='Basis', from_mix=False)
mouth_z = 0.873 * H
mouth_half = 0.040 * H
mouth_span = 0.030 * H


def add_key(name, move):
    key = body.shape_key_add(name=name, from_mix=False)
    key.value = 0.0
    for index, vertex in enumerate(body.data.vertices):
        co = vertex.co
        target = move(co.copy(), co)
        if target is not None:
            key.data[index].co = target
    return key


def reset_shapes():
    for shape in body.data.shape_keys.key_blocks:
        shape.value = 0.0


def blink_move(co, original):
    for eye_x in (-eye_dx, eye_dx):
        if (
            abs(original.x - eye_x) < 0.024 * H
            and abs(original.z - eye_z) < 0.014 * H
            and original.y < front + 0.075 * H
        ):
            co.z = eye_z + (original.z - eye_z) * 0.12
            return co
    return None


def in_mouth(co, span_x=mouth_half, span_z=mouth_span):
    return (
        abs(co.x) < span_x
        and abs(co.z - mouth_z) < span_z
        and co.y < front + 0.085 * H
    )


def mouth_open_move(co, original, amount=1.0, width=1.0, roundness=0.0):
    if not in_mouth(original, mouth_half * width, mouth_span):
        return None
    if original.z < mouth_z:
        co.z -= 0.022 * H * amount
    else:
        co.z += 0.004 * H * amount
    if roundness:
        co.x = original.x * (1.0 - 0.35 * roundness)
    return co


def smile_move(co, original):
    if not in_mouth(original, mouth_half * 1.15, mouth_span * 0.90):
        return None
    if original.z < mouth_z:
        co.z += 0.004 * H
    if abs(original.x) > 0.012 * H:
        co.x += (1 if original.x > 0 else -1) * 0.008 * H
        co.z += 0.007 * H
    return co


def viseme_move(co, original, lower=0.0, width=1.0, roundness=0.0, corners=0.0):
    if not in_mouth(original, mouth_half * 1.2 * width, mouth_span * 0.90):
        return None
    if original.z < mouth_z:
        co.z -= 0.022 * H * lower
    else:
        co.z += 0.005 * H * lower
    co.x = original.x * (1.0 - 0.32 * roundness + 0.22 * corners)
    if corners:
        co.z += (0.008 * H * corners) * (1 if original.x >= 0 else -1)
    return co


add_key('blink', blink_move)
add_key('mouth_open', lambda co, original: mouth_open_move(co, original, 1.0))
add_key('smile', smile_move)
add_key('viseme_aa', lambda co, original: viseme_move(co, original, lower=1.0, roundness=0.45))
add_key('viseme_E', lambda co, original: viseme_move(co, original, lower=0.45, width=1.25, corners=0.9))
add_key('viseme_I', lambda co, original: viseme_move(co, original, lower=0.18, width=0.85, corners=0.45))
add_key('viseme_O', lambda co, original: viseme_move(co, original, lower=0.75, roundness=1.0))
add_key('viseme_U', lambda co, original: viseme_move(co, original, lower=0.35, roundness=0.8))

# A small, newly modelled clinic badge: gold frame and ivory face, on the
# character's left chest. It follows the chest bone with a rigid weight.
chest_ys = [
    v.co.y
    for v in body.data.vertices
    if abs(v.co.z - 0.72 * H) < 0.035 * H and abs(v.co.x) < 0.075 * H
]
badge_y = (min(chest_ys) if chest_ys else front + 0.02 * H) - 0.003 * H


def add_badge_part(name, width, height, depth, location, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    part = bpy.context.object
    part.name = name
    part.data.name = f'{name}Mesh'
    part.scale = (width, depth, height)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    material = bpy.data.materials.new(f'{name}Material')
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.38
    bsdf.inputs['Metallic'].default_value = 0.25
    part.data.materials.append(material)
    return part


badge_x = -0.060 * H
badge_z = 0.735 * H
frame = add_badge_part(
    'RavanPlusBadgeFrame',
    0.026 * H,
    0.015 * H,
    0.002 * H,
    (badge_x, badge_y, badge_z),
    (0.58, 0.44, 0.18),
)
face = add_badge_part(
    'RavanPlusBadgeFace',
    0.022 * H,
    0.011 * H,
    0.002 * H,
    (badge_x, badge_y - 0.0014 * H, badge_z),
    (0.92, 0.90, 0.84),
)
for part in (frame, face):
    part.parent = rig
    modifier = part.modifiers.new('Armature', 'ARMATURE')
    modifier.object = rig
    group = part.vertex_groups.new(name='chest')
    group.add(list(range(len(part.data.vertices))), 1.0, 'REPLACE')

# Export the new avatar with every blendshape at rest.
reset_shapes()
bpy.ops.object.select_all(action='DESELECT')
for obj in (body, rig, frame, face):
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_animations=False,
    export_morph=True,
    export_skins=True,
    export_yup=True,
    export_apply=False,
    export_materials='EXPORT',
    export_image_format='AUTO',
)

# Render inspection pictures, so the result is looked at rather than assumed.
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.render.resolution_x = 720
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False

world = bpy.data.worlds.new('RavanPlusStudio')
scene.world = world
world.use_nodes = True
background = world.node_tree.nodes.get('Background')
background.inputs[0].default_value = (0.86, 0.82, 0.76, 1.0)
background.inputs[1].default_value = 0.65


def add_light(name, location, energy, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    look_at(obj, (0, 0, 1.0))
    return obj


add_light('Key', (-2.0, -3.0, 2.7), 520, 2.4, (1.0, 0.92, 0.82))
add_light('Fill', (2.2, -2.0, 1.9), 240, 2.2, (0.82, 0.90, 1.0))
add_light('Rim', (0.4, 2.2, 2.8), 360, 2.0, (0.94, 0.86, 1.0))

camera_data = bpy.data.cameras.new('RavanPlusCamera')
camera_data.lens = 50
camera_data.sensor_fit = 'VERTICAL'
camera_data.sensor_height = 24
camera = bpy.data.objects.new('RavanPlusCamera', camera_data)
scene.collection.objects.link(camera)
scene.camera = camera

camera.location = (0.0, -4.0, 0.92)
look_at(camera, (0.0, 0.0, 0.90))
reset_shapes()
scene.render.filepath = PREVIEW_FRONT
bpy.ops.render.render(write_still=True)

camera.location = (0.95, -1.65, 1.45)
camera_data.lens = 65
look_at(camera, (0.0, 0.0, 1.36))
reset_shapes()
scene.render.filepath = PREVIEW_PORTRAIT
bpy.ops.render.render(write_still=True)

reset_shapes()
body.data.shape_keys.key_blocks['blink'].value = 0.95
scene.render.filepath = PREVIEW_BLINK
bpy.ops.render.render(write_still=True)

reset_shapes()
body.data.shape_keys.key_blocks['mouth_open'].value = 0.60
body.data.shape_keys.key_blocks['smile'].value = 0.30
scene.render.filepath = PREVIEW_SPEAKING
bpy.ops.render.render(write_still=True)
reset_shapes()

body.data.calc_loop_triangles()
report = [
    'RavanPlus psychologist avatar build',
    '===================================',
    'Base: CC0 Realistic Young Woman, mint.gg, generated by Mint Modeler (December 2026).',
    'This is a new GLB: new armature, new skin weights, new facial blendshapes,',
    'a newly modelled clinic badge and newly rendered inspection pictures.',
    'It does not load or reuse the old public/models/psychologist.glb.',
    '',
    f'File: {os.path.relpath(OUT, ROOT)}',
    f'Base file: {os.path.relpath(BASE, ROOT)}',
    f'Height: {HEIGHT:.2f} m',
    f'Vertices: {len(body.data.vertices)}',
    f'Triangles: {len(body.data.loop_triangles)}',
    f'Bones: {len(rig.data.bones)}',
    'Bone names: ' + ', '.join(b.name for b in rig.data.bones),
    'Blendshapes: ' + ', '.join(k.name for k in body.data.shape_keys.key_blocks),
    'Rigid badge parts: RavanPlusBadgeFrame, RavanPlusBadgeFace',
    '',
    'Inspection pictures:',
    f'  {os.path.relpath(PREVIEW_FRONT, ROOT)}',
    f'  {os.path.relpath(PREVIEW_PORTRAIT, ROOT)}',
    f'  {os.path.relpath(PREVIEW_BLINK, ROOT)}',
    f'  {os.path.relpath(PREVIEW_SPEAKING, ROOT)}',
    '',
    'Not verified here: the character is a new rigged GLB built from a CC0',
    'realistic base, not a bespoke sculpt; photorealistic human likeness and',
    'every facial shape still need a person to look at the pictures.',
]

os.makedirs(os.path.dirname(REPORT), exist_ok=True)
with open(REPORT, 'w', encoding='utf-8') as handle:
    handle.write('\n'.join(report) + '\n')
log('\n'.join(report))
log('build complete')
