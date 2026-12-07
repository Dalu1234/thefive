# Adds clothes (hoodie + sweats) and a hood to posed.blend -> dressed.blend
import bpy, bmesh
from mathutils import Vector
import os
S = os.environ.get('CUTSCENE_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')) + '/'
bpy.ops.wm.open_mainfile(filepath=S + 'posed.blend')
body = next(o for o in bpy.data.objects if o.type == 'MESH')

def baked_copy(name):
    dg = bpy.context.evaluated_depsgraph_get()
    mask = body.modifiers.get('Hide helpers')
    mask.show_viewport = False; mask.show_render = False
    dg.update()
    me = bpy.data.meshes.new_from_object(body.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    mask.show_viewport = True; mask.show_render = True
    o = bpy.data.objects.new(name, me); o.matrix_world = body.matrix_world.copy()
    bpy.context.scene.collection.objects.link(o)
    return o

def keep(o, test):
    bm = bmesh.new(); bm.from_mesh(o.data)
    dl = bm.verts.layers.deform.active
    idx = {g.name: g.index for g in body.vertex_groups}
    kill = [v for v in bm.verts if not test(v[dl], idx)]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(o.data); bm.free()

def w(d, idx, name): return d.get(idx[name], 0.0)

# Hoodie + sweats: the body skin, minus head, hands and feet, puffed out and smoothed.
cl = baked_copy('Clothes')
def is_clothes(d, idx):
    if w(d, idx, 'body') < 0.5: return False
    bad = sum(w(d, idx, n) for n in ('head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'))
    return bad < 0.35
keep(cl, is_clothes)
m = cl.modifiers.new('puff', 'DISPLACE'); m.strength = 0.016; m.mid_level = 0
m = cl.modifiers.new('fold', 'DISPLACE'); t = bpy.data.textures.new('folds', 'CLOUDS'); t.noise_scale = 0.05; m.texture = t; m.strength = 0.012
m = cl.modifiers.new('soft', 'SMOOTH'); m.iterations = 12; m.factor = 0.8
m = cl.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.006
m = cl.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 2

# Hood: the head's own skin, blown up, with the face cut out of the front.
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
hb = rig.pose.bones['head']
hm = rig.matrix_world @ hb.matrix
center = hm @ Vector((0, 0.06, 0))
hood = baked_copy('Hood')
_li = body.vertex_groups['lips'].index
_lips = [hood.matrix_world @ v.co for v in hood.data.vertices if any(g.group == _li and g.weight > 0.5 for g in v.groups)]
_hi = body.vertex_groups['head'].index
_head = [hood.matrix_world @ v.co for v in hood.data.vertices if any(g.group == _hi and g.weight > 0.9 for g in v.groups)]
center = sum(_head, Vector()) / len(_head)
face = (sum(_lips, Vector()) / len(_lips) - center).normalized()
keep(hood, lambda d, idx: w(d, idx, 'body') > 0.5 and (w(d, idx, 'head') + w(d, idx, 'neck_01')) > 0.6)
mw = hood.matrix_world; inv = mw.inverted()
bm = bmesh.new(); bm.from_mesh(hood.data)
kill = []
for v in bm.verts:
    p = mw @ v.co
    d = p - center
    if d.normalized().dot(face) > 0.2: kill.append(v); continue
    v.co = inv @ (center + d * 1.22)
bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(hood.data); bm.free()
print('FACE', tuple(face))
m = hood.modifiers.new('soft', 'SMOOTH'); m.iterations = 8
m = hood.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.012
m = hood.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 2
for o in (cl, hood):
    for p in o.data.polygons: p.use_smooth = True
bpy.ops.wm.save_as_mainfile(filepath=S + 'dressed.blend')
print('DRESSED', len(cl.data.vertices), len(hood.data.vertices))
