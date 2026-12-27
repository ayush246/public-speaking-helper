"""Blender: Rocketbox avatar folders and animation FBX files -> GLB.
blender -b --factory-startup -P tools/cast.py -- avatars|clips OUT_DIR ITEM..."""
import bpy, sys, os, glob
mode, out, *items = sys.argv[sys.argv.index('--') + 1:]
KEEP = {'AK_09_EyeBlinkLeft': 'blinkL', 'AK_10_EyeBlinkRight': 'blinkR', 'AK_44_MouthSmileLeft': 'smileL', 'AK_45_MouthSmileRight': 'smileR',
        'AK_30_MouthFrownLeft': 'frownL', 'AK_31_MouthFrownRight': 'frownR', 'AK_25_JawOpen': 'jaw', 'AK_03_BrowInnerUp': 'browUp',
        'AK_01_BrowDownLeft': 'browL', 'AK_02_BrowDownRight': 'browR', 'AA_VI_13_O': 'o'}

def material(m, folder):
    part = m.name.split('_')[1].split('.')[0]
    tex = lambda kind: next(iter(glob.glob(f'{folder}/*_{part}_{kind}.png')), None)
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], o.inputs[0])
    b.inputs['Roughness'].default_value = 0.8 if part == 'body' else 0.6
    if tex('color'):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex('color')); nt.links.new(t.outputs[0], b.inputs['Base Color'])
        if part == 'opacity': nt.links.new(t.outputs[1], b.inputs['Alpha'])
    if tex('normal') and part != 'opacity':
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex('normal')); t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal'])
    m.name = part

def export(path, **kw):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, **kw)

for item in items:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    name = os.path.splitext(os.path.basename(item))[0]
    if mode == 'clips':
        bpy.context.scene.render.fps = 30
        bpy.ops.wm.fbx_import(filepath=item)
        for o in [o for o in bpy.data.objects if o.type != 'ARMATURE']: bpy.data.objects.remove(o)
        export(f'{out}/{name}.glb', export_animations=True, export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=False, export_def_bones=False)
        continue
    bpy.ops.wm.fbx_import(filepath=glob.glob(item + '/*_facial.fbx')[0])
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH'); bpy.context.view_layer.objects.active = mesh
    for m in mesh.data.materials: material(m, item)
    for k in list(mesh.data.shape_keys.key_blocks)[1:]:
        if k.name in KEEP: k.name = KEEP[k.name]; k.value = 0
        else: mesh.shape_key_remove(k)
    mesh.name = 'full'
    lod = mesh.copy(); lod.data = mesh.data.copy(); lod.name = 'lod'; bpy.context.collection.objects.link(lod)
    lod.shape_key_clear()
    bpy.ops.object.select_all(action='DESELECT'); lod.select_set(True); bpy.context.view_layer.objects.active = lod
    d = lod.modifiers.new('d', 'DECIMATE'); d.ratio = 0.24; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
    export(f'{out}/{name}.glb', export_animations=False, export_morph=True, export_morph_normal=False, export_skins=True, export_image_format='AUTO')
    print('OK', name, len(mesh.data.polygons), len(lod.data.polygons))
