# Shared helpers and layout for the dorm room. Units are metres, Z up.
# Room interior: X 0..3.4 (left wall = bed wall, right wall = desk/sink wall), Y 0..4.4 (door at Y=0, window at Y=4.4).
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, Euler

WORK = os.environ.get('ROOM_WORK', os.path.join(os.environ.get('TEMP', '.'), 'room'))
ASSETS = os.path.join(WORK, 'assets')
IMG = os.path.join(WORK, 'img')

RW, RD, RH = 3.4, 4.4, 2.55
BED = dict(x0=0.03, x1=1.02, y0=2.30, y1=4.33)
MZ0, MZ1 = 0.45, 0.66                      # mattress bottom/top
WIN = dict(x0=1.10, x1=2.30, z0=0.95, z1=2.15)
DOOR = dict(x0=1.70, x1=2.60, z1=2.10)
DESK = dict(x0=2.78, x1=3.38, y0=2.55, y1=3.85, z=0.76)
SINK = dict(y0=0.85, y1=1.35, rim=0.84)
NIGHT = dict(x0=1.07, x1=1.47, y0=3.86, y1=4.30, z=0.58)
STREET = Vector((9.3, 8.95, 6.0))         # street lamp head, outside


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def mesh_obj(name, bm, mat=None, smooth_angle=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me))
    if mat:
        me.materials.append(mat)
    if smooth_angle is not None:
        smooth_by_angle(o, smooth_angle)
    return o


def smooth_by_angle(o, deg=35):
    bm = bmesh.new(); bm.from_mesh(o.data)
    lim = math.radians(deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = (not e.is_manifold) or e.calc_face_angle(0) < lim
    bm.to_mesh(o.data); bm.free()


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    old = o.data
    o.modifiers.clear()
    o.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return o


def bm_bevel(bm, width, segs=3, angle=30):
    lim = math.radians(angle)
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > lim]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, offset_type='OFFSET', segments=segs, profile=0.5,
                        affect='EDGES', clamp_overlap=True)


def box(name, size, loc, mat=None, bevel=0.003, rot=(0, 0, 0), segs=3, apply=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bm_bevel(bm, bevel, segs)
    o = mesh_obj(name, bm, mat)
    o.location = loc; o.rotation_euler = rot
    smooth_by_angle(o, 35)
    return o


def cyl(name, r, h, loc, mat=None, verts=48, bevel=0.0, rot=(0, 0, 0), r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bevel:
        bm_bevel(bm, bevel, 3, 45)
    o = mesh_obj(name, bm, mat)
    o.location = loc; o.rotation_euler = rot
    smooth_by_angle(o, 40)
    return o


def lathe(name, prof, loc, mat=None, segs=64):
    """prof: list of (r, z) from bottom centre to top centre. Builds a closed surface of revolution."""
    bm = bmesh.new()
    rings = []
    for r, z in prof:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    uv = bm.loops.layers.uv.new('UVMap')
    n = len(rings) - 1
    for k, (a, b) in enumerate(zip(rings, rings[1:])):
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            for l, (u, v) in zip(f.loops, [(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)]):
                l[uv].uv = (u / segs, v / n)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    o = mesh_obj(name, bm, mat)
    o.location = loc
    smooth_by_angle(o, 50)
    return o


def node(nt, kind, loc=(0, 0), **inputs):
    n = nt.nodes.new(kind); n.location = loc
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    P = m.node_tree.nodes['Principled BSDF']
    P.inputs['Base Color'].default_value = (*color, 1)
    P.inputs['Roughness'].default_value = rough
    P.inputs['Metallic'].default_value = metal
    for k, v in kw.items():
        P.inputs[k].default_value = v
    return m


def img(path, noncolor=False):
    i = bpy.data.images.load(path, check_existing=True)
    if noncolor:
        i.colorspace_settings.name = 'Non-Color'
    return i


def rough_variation(nt, P, base_socket, scale=6.0, amount=0.25, loc=(-400, -300)):
    """Multiply a roughness socket by low-frequency noise so no surface is uniformly glossy."""
    tc = node(nt, 'ShaderNodeTexCoord', (loc[0] - 600, loc[1]))
    nz = node(nt, 'ShaderNodeTexNoise', (loc[0] - 400, loc[1]), Scale=scale, Detail=6.0)
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    mr = node(nt, 'ShaderNodeMapRange', (loc[0] - 200, loc[1]))
    mr.inputs['To Min'].default_value = 1 - amount; mr.inputs['To Max'].default_value = 1 + amount
    nt.links.new(nz.outputs['Fac'], mr.inputs['Value'])
    mul = node(nt, 'ShaderNodeMath', loc); mul.operation = 'MULTIPLY'; mul.use_clamp = True
    if base_socket is None:
        mul.inputs[0].default_value = P.inputs['Roughness'].default_value
    else:
        nt.links.new(base_socket, mul.inputs[0])
    nt.links.new(mr.outputs['Result'], mul.inputs[1])
    nt.links.new(mul.outputs[0], P.inputs['Roughness'])
    return mul


def pbr(name, tex, size=1.0, tint=(1, 1, 1), sat=1.0, val=1.0, rough=(0.0, 1.0), nor=1.0, coord='OBJECT',
        box=True, rough_var=0.2, disp_bump=0.0, sheen=0.0, diff_mix=1.0, ref=None):
    """Poly Haven texture set material. size = metres one tile covers."""
    d = os.path.join(ASSETS, 'tex', tex)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; L = nt.links
    P = nt.nodes['Principled BSDF']
    tc = node(nt, 'ShaderNodeTexCoord', (-1400, 0))
    if ref is not None:
        tc.object = ref
    mp = node(nt, 'ShaderNodeMapping', (-1200, 0))
    mp.inputs['Scale'].default_value = (1 / size, 1 / size, 1 / size)
    L.new(tc.outputs['Object' if coord == 'OBJECT' else 'UV'], mp.inputs['Vector'])

    def t(fn, nc, y):
        n = nt.nodes.new('ShaderNodeTexImage'); n.location = (-900, y)
        n.image = img(os.path.join(d, fn), nc)
        if box and coord == 'OBJECT':
            n.projection = 'BOX'; n.projection_blend = 0.25
        L.new(mp.outputs['Vector'], n.inputs['Vector'])
        return n
    dif = t('diff.jpg', False, 300)
    hsv = node(nt, 'ShaderNodeHueSaturation', (-600, 300), Saturation=sat, Value=val)
    L.new(dif.outputs['Color'], hsv.inputs['Color'])
    mix = node(nt, 'ShaderNodeMix', (-400, 300)); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    L.new(hsv.outputs['Color'], mix.inputs[6]); mix.inputs[7].default_value = (*tint, 1)
    if diff_mix < 1.0:
        # Blend toward the flat tint (used for "painted" versions of raw textures).
        m2 = node(nt, 'ShaderNodeMix', (-250, 300)); m2.data_type = 'RGBA'
        m2.inputs['Factor'].default_value = diff_mix
        m2.inputs[6].default_value = (*tint, 1); L.new(mix.outputs[2], m2.inputs[7])
        L.new(m2.outputs[2], P.inputs['Base Color'])
    else:
        L.new(mix.outputs[2], P.inputs['Base Color'])
    rg = t('rough.jpg', True, 0)
    mr = node(nt, 'ShaderNodeMapRange', (-600, 0))
    mr.inputs['To Min'].default_value = rough[0]; mr.inputs['To Max'].default_value = rough[1]
    L.new(rg.outputs['Color'], mr.inputs['Value'])
    if rough_var:
        rough_variation(nt, P, mr.outputs['Result'], amount=rough_var, loc=(-250, -150))
    else:
        L.new(mr.outputs['Result'], P.inputs['Roughness'])
    nm = t('nor.jpg', True, -300)
    nn = node(nt, 'ShaderNodeNormalMap', (-500, -300), Strength=nor)
    L.new(nm.outputs['Color'], nn.inputs['Color'])
    if disp_bump:
        dp = t('disp.jpg', True, -600)
        bp = node(nt, 'ShaderNodeBump', (-300, -450), Strength=1.0, Distance=disp_bump)
        L.new(dp.outputs['Color'], bp.inputs['Height']); L.new(nn.outputs['Normal'], bp.inputs['Normal'])
        L.new(bp.outputs['Normal'], P.inputs['Normal'])
    else:
        L.new(nn.outputs['Normal'], P.inputs['Normal'])
    if sheen:
        P.inputs['Sheen Weight'].default_value = sheen
        P.inputs['Sheen Roughness'].default_value = 0.6
    return m


def image_mat(name, path, rough=0.5, emission=0.0, uv=True, metal=0.0, coat=0.0, ext='REPEAT'):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; P = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(path); t.location = (-500, 200); t.extension = ext
    nt.links.new(t.outputs['Color'], P.inputs['Base Color'])
    P.inputs['Roughness'].default_value = rough; P.inputs['Metallic'].default_value = metal
    if coat:
        P.inputs['Coat Weight'].default_value = coat; P.inputs['Coat Roughness'].default_value = 0.05
    if emission:
        nt.links.new(t.outputs['Color'], P.inputs['Emission Color'])
        P.inputs['Emission Strength'].default_value = emission
    rough_variation(nt, P, None, scale=20, amount=0.3)
    return m


def emit_mat(name, color, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
    e = node(nt, 'ShaderNodeEmission', (0, 0), Strength=strength); e.inputs['Color'].default_value = (*color, 1)
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    return m


def import_gltf(path, loc, rot=(0, 0, 0), scale=1.0, name=None):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(name or os.path.basename(path), None); link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.location = loc; root.rotation_euler = rot; root.scale = (scale,) * 3
    return root, new


def aim(o, target, roll=0.0):
    d = Vector(target) - o.location
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if roll:
        o.rotation_euler.rotate_axis('Z', math.radians(roll))


def rounded_rect(bm, w, h, r, z=0.0, n=8):
    pts = []
    for cx, cy, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z)))
    return pts


def slab(name, w, h, t, r, mat=None, bevel=0.0008):
    """Rounded-corner slab (phones, tags, sticky pads)."""
    bm = bmesh.new()
    ring = rounded_rect(bm, w, h, r)
    f = bm.faces.new(ring)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    vs = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, t), verts=vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new('UVMap')
    for fc in bm.faces:
        for l in fc.loops:
            l[uv].uv = (l.vert.co.x / w + 0.5, l.vert.co.y / h + 0.5)
    if bevel:
        bm_bevel(bm, bevel, 3, 60)
    o = mesh_obj(name, bm, mat)
    smooth_by_angle(o, 50)
    return o


_TPL = {}


def template(kind, **kw):
    """Cached primitive (coords, faces) so many copies can be stamped into one bmesh quickly."""
    key = (kind, tuple(sorted(kw.items())))
    if key not in _TPL:
        b = bmesh.new()
        getattr(bmesh.ops, kind)(b, **kw)
        b.verts.index_update()
        _TPL[key] = ([v.co.copy() for v in b.verts], [[v.index for v in f.verts] for f in b.faces])
        b.free()
    return _TPL[key]


def stamp(bm, kind, fn, **kw):
    """Add a primitive to bm; fn maps each template coord (Vector) to its final position."""
    co, faces = template(kind, **kw)
    vs = [bm.verts.new(fn(c.copy())) for c in co]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    return vs
