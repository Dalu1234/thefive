# Second pass on the room, for the floor and bed shots:
#   - a hoodie you can read as one: hood with its opening and lining, drawstrings with metal tips and grommets,
#     kangaroo pocket, ribbed cuffs and hem (cloth-simmed onto the floor)
#   - a pair of white low-top sneakers, one kicked onto its side
#   - the backpack face down beside the hoodie at the edge of the hallway light, straps up, notebooks spilling from it
#     (every floor prop is nudged until it clears the others in plan, so nothing intersects)
#   - the slides moved under the bed
#   - softer pillow edges
#   - the empty charger cable rerouted across the sheet and over the edge, with a tiny lit LED at the plug
# Reads <ROOM_WORK>/room.blend (from build.py) and writes <ROOM_WORK>/room_x.blend, which shot.py uses when it exists.
# Usage: blender --background --python extras.py
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, Euler, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, 'room.blend'))
sc = bpy.context.scene
O = bpy.data.objects
R = random.Random(5)

# layout of the floor pile, in the hallway light wedge (it runs from the door gap at x~1.72 toward the bed foot)
HOODIE_AT, HOODIE_RZ = Vector((1.16, 1.80)), math.radians(-38)
BAG_AT, BAG_ROT = Vector((1.74, 1.50, 0.122)), (math.radians(90), math.radians(-6), math.radians(-110))
SHOE_A = ((1.52, 1.10), math.radians(70), False)      # upright, toe toward the bed
SHOE_B = ((1.16, 1.30), math.radians(-70), True)      # kicked onto its side


def kill(*names):
    for n in names:
        o = O.get(n)
        if o:
            for c in list(o.children_recursive):
                bpy.data.objects.remove(c, do_unlink=True)
            bpy.data.objects.remove(o, do_unlink=True)


# ------------------------------------------------------------------ hoodie
kill('hoodie')
SX0, SX1, SY0, SY1, D = -0.82, 0.82, -0.40, 0.66, 0.02
NX, NY = round((SX1 - SX0) / D), round((SY1 - SY0) / D)


def body_top(u):
    return 0.30 - 0.12 * max(0.0, abs(u) - 0.15)


def garment(u, v):
    au = abs(u)
    if au < 0.28 and -0.36 < v < body_top(u):
        return True
    if 0.25 < au < 0.80:                                  # sleeves
        t = (au - 0.25) / 0.55
        return 0.03 + t * 0.07 < v < 0.27 - t * 0.04
    if au < 0.17 and 0.26 <= v:                           # hood
        return (u / 0.17) ** 2 + ((v - 0.42) / 0.22) ** 2 < 1.0 or v < 0.42
    return False


def hood_hole(u, v):                                      # the face opening: front layer only
    return (u / 0.12) ** 2 + ((v - 0.45) / 0.14) ** 2 < 1.0


def gap(u, v):
    return 0.06 if v > 0.30 and abs(u) < 0.17 else 0.03


bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
V = {}


def vert(i, j, k):
    key = (i, j, k)
    if key not in V:
        x = SX0 + D * i; y = SY0 + D * j
        g = gap(x, y)
        V[key] = bm.verts.new((x, y, g / 2 if k == 0 else -g / 2))
    return V[key]


for k in (0, 1):
    for i in range(NX):
        for j in range(NY):
            cx = SX0 + D * (i + 0.5); cy = SY0 + D * (j + 0.5)
            if not garment(cx, cy) or (k == 0 and hood_hole(cx, cy)):
                continue
            q = [vert(i, j, k), vert(i + 1, j, k), vert(i + 1, j + 1, k), vert(i, j + 1, k)]
            f = bm.faces.new(q if k == 0 else q[::-1])
            for l in f.loops:
                l[uvl].uv = (l.vert.co.x + (0 if k == 0 else 3.0), l.vert.co.y)
# stitch front to back along the outer outline only (the hood opening stays a free edge)
inv = {id(v): key for key, v in V.items()}
bm.edges.ensure_lookup_table()
back_boundary = set()
for e in bm.edges:
    if e.is_boundary:
        ka, kb = inv[id(e.verts[0])], inv[id(e.verts[1])]
        if ka[2] == 1:
            back_boundary.add(frozenset((ka[:2], kb[:2])))
for e in list(bm.edges):
    if e.is_boundary:
        ka, kb = inv[id(e.verts[0])], inv[id(e.verts[1])]
        if ka[2] == 0 and frozenset((ka[:2], kb[:2])) in back_boundary:
            a2, b2 = V.get((ka[0], ka[1], 1)), V.get((kb[0], kb[1], 1))
            if a2 and b2:
                try:
                    bm.faces.new((e.verts[0], e.verts[1], b2, a2))
                except ValueError:
                    pass
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.verts.index_update()
FRONT = {key[:2]: v.index for key, v in V.items() if key[2] == 0}
me = bpy.data.meshes.new('hoodie'); bm.to_mesh(me); bm.free()
hd = link(bpy.data.objects.new('hoodie', me))


def sleeve_swing(side, pivot, ang, lift):
    """Swing one sleeve in the plane about the shoulder, blending in over the first 15 cm so the armpit stretches."""
    for vv in hd.data.vertices:
        u = vv.co.x * side
        if u <= pivot.x:
            continue
        w = min(1.0, (u - pivot.x) / 0.15)
        a = ang * w * side
        p = Vector((vv.co.x, vv.co.y)) - Vector((pivot.x * side, pivot.y))
        p = Matrix.Rotation(a, 2) @ p
        vv.co.x = p.x + pivot.x * side; vv.co.y = p.y + pivot.y
        vv.co.z += lift * w


def bunch(side, u0, u1, amp, waves, squeeze):
    """Concertina a stretch of sleeve: shorten it and push folds up."""
    for vv in hd.data.vertices:
        u = vv.co.x * side
        if u < u0:
            continue
        t = min(1.0, (u - u0) / (u1 - u0))
        vv.co.x -= side * (u - u0) * squeeze * min(1.0, t * 1.5)
        vv.co.z += amp * math.sin(t * waves * math.pi) ** 2


sleeve_swing(+1, Vector((0.25, 0.22)), math.radians(-58), 0.035)   # right sleeve down along the body
sleeve_swing(-1, Vector((0.25, 0.22)), math.radians(14), 0.0)      # left sleeve flung up a little
bunch(-1, 0.42, 0.80, 0.022, 3, 0.22)                               # left forearm pushed up
for vv in hd.data.vertices:                                         # hem rolled up a touch at one side, a little noise
    p = vv.co * 5.0
    vv.co.z += 0.012 * noise.noise(p + Vector((1.3, 2.1, 0))) + 0.006
hd.rotation_euler = (0, 0, HOODIE_RZ); hd.location = (HOODIE_AT.x, HOODIE_AT.y, 0.07)
bpy.context.view_layer.update()
hd.data.transform(hd.matrix_world); hd.matrix_world = Matrix()

# collider: the floor, briefly
bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=2.5)
fl = mesh_obj('sim_floor', bm); fl.location = (HOODIE_AT.x, HOODIE_AT.y, 0.0)
cm = fl.modifiers.new('col', 'COLLISION'); fl.collision.thickness_outer = 0.003; fl.collision.cloth_friction = 12
m = hd.modifiers.new('cloth', 'CLOTH'); s = m.settings
s.quality = 7; s.mass = 0.35
s.tension_stiffness = s.compression_stiffness = 12; s.shear_stiffness = 6; s.bending_stiffness = 0.7; s.air_damping = 1.5
c = m.collision_settings
c.distance_min = 0.004; c.collision_quality = 3; c.friction = 12
c.use_self_collision = True; c.self_distance_min = 0.004; c.self_friction = 10
F = 55
sc.frame_start, sc.frame_end = 1, F
m.point_cache.frame_end = F
for f in range(1, F + 1):
    sc.frame_set(f)
apply_mods(hd)
bpy.data.objects.remove(fl, do_unlink=True)
zs = [v.co.z for v in hd.data.vertices]
print('hoodie z range', round(min(zs), 3), round(max(zs), 3), flush=True)

# material: grey marl jersey with ribbed cuffs and hem (masks in the flat-pattern UVs)
m_h = pbr('hoodie_x', 'jogging_melange', size=0.35, tint=(0.60, 0.60, 0.63), val=1.0, rough=(0.78, 0.96), nor=1.0,
          coord='UV', box=False, sheen=0.5)
nt = m_h.node_tree; L = nt.links; P = nt.nodes['Principled BSDF']
nm = [n for n in nt.nodes if n.bl_idname == 'ShaderNodeNormalMap'][0]
tc = node(nt, 'ShaderNodeTexCoord', (-1600, -900)); sep = node(nt, 'ShaderNodeSeparateXYZ', (-1400, -900))
L.new(tc.outputs['UV'], sep.inputs[0])


def mth(op, a, b=None, loc=(0, 0)):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op; n.location = loc
    for idx, val in enumerate((a, b)):
        if val is None:
            continue
        if isinstance(val, (int, float)):
            n.inputs[idx].default_value = val
        else:
            L.new(val, n.inputs[idx])
    return n.outputs[0]


X, Y = sep.outputs['X'], sep.outputs['Y']
xp = mth('SUBTRACT', X, mth('MULTIPLY', mth('GREATER_THAN', X, 1.5), 3.0))
cuff = mth('GREATER_THAN', mth('ABSOLUTE', xp), 0.70)
hem = mth('LESS_THAN', Y, -0.305)
rib_h = mth('SINE', mth('MULTIPLY', xp, 2 * math.pi / 0.006))
rib_c = mth('SINE', mth('MULTIPLY', Y, 2 * math.pi / 0.006))
height = mth('ADD', mth('MULTIPLY', hem, rib_h), mth('MULTIPLY', cuff, rib_c))
bp = node(nt, 'ShaderNodeBump', (-200, -700), Strength=0.7, Distance=0.0012)
L.new(height, bp.inputs['Height']); L.new(nm.outputs['Normal'], bp.inputs['Normal'])
L.new(bp.outputs['Normal'], P.inputs['Normal'])
hd.data.materials.append(m_h)
for p in hd.data.polygons:
    p.use_smooth = True
sub = hd.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2

# kangaroo pocket: a second layer over the front, open along the slanted sides
bm = bmesh.new(); bm.from_mesh(hd.data); uvl = bm.loops.layers.uv.active
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()


def in_pocket(u, v):
    if not (-0.30 < v < -0.075):
        return False
    half = 0.115 + (-0.075 - v) / 0.225 * 0.06              # trapezoid: wider at the hem
    return abs(u) < half


pf = [f for f in bm.faces if all(l[uvl].uv.x < 1.5 for l in f.loops)
      and in_pocket(sum(l[uvl].uv.x for l in f.loops) / len(f.loops), sum(l[uvl].uv.y for l in f.loops) / len(f.loops))]
nb = bmesh.new(); vm = {}
for f in pf:
    vs = []
    for v in f.verts:
        if v.index not in vm:
            vm[v.index] = nb.verts.new(v.co + v.normal * 0.0055)
        vs.append(vm[v.index])
    try:
        nb.faces.new(vs)
    except ValueError:
        pass
bm.free()
pk = mesh_obj('hoodie_pocket', nb, m_h)
for p in pk.data.polygons:
    p.use_smooth = True
so = pk.modifiers.new('s', 'SOLIDIFY'); so.thickness = 0.0028; so.offset = -1
pk.modifiers.new('sub', 'SUBSURF').render_levels = 2


def surf(u, v, lift=0.004):
    """World point on the hoodie front at flat-pattern (u, v), plus its normal."""
    i = round((u - SX0) / D); j = round((v - SY0) / D)
    for di, dj in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1)]:
        idx = FRONT.get((i + di, j + dj))
        if idx is not None:
            vv = hd.data.vertices[idx]
            return vv.co + vv.normal * lift, vv.normal.copy()
    raise KeyError((u, v))


# drawstrings out of two grommets at the bottom of the hood opening, down over the chest, metal tips
m_cord = mat('cord', (0.80, 0.79, 0.76), 0.75, **{'Sheen Weight': 0.4})
m_metal = mat('aglet', (0.75, 0.74, 0.72), 0.28, 1.0)
for side, wig in ((-1, 0.012), (1, -0.018)):
    path = [(side * 0.045, 0.305), (side * 0.050, 0.25), (side * 0.040 + wig, 0.17), (side * 0.055 - wig, 0.09), (side * 0.048, 0.035)]
    pts = [surf(u, v, 0.0045)[0] for u, v in path]
    cu = bpy.data.curves.new('drawstring', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0028; cu.bevel_resolution = 3
    cu.resolution_u = 16
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for b_, p_ in zip(sp.bezier_points, pts):
        b_.co = p_; b_.handle_left_type = b_.handle_right_type = 'AUTO'
    ob = link(bpy.data.objects.new('drawstring', cu)); ob.scale = (1, 1, 1); cu.materials.append(m_cord)
    # flatten the cord a little (it's a flat lace)
    a, b = pts[-2], pts[-1]
    d = (b - a).normalized()
    ag = cyl('aglet', 0.0032, 0.024, b + d * 0.010, m_metal, verts=16)
    ag.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    gp, gn = surf(side * 0.045, 0.305, 0.0015)
    gr = cyl('grommet', 0.0052, 0.002, gp, m_metal, verts=24)
    gr.rotation_euler = gn.to_track_quat('Z', 'Y').to_euler()

# ------------------------------------------------------------------ sneakers
m_up = mat('sneaker_upper', (0.74, 0.73, 0.70), 0.42)
nt = m_up.node_tree; P = nt.nodes['Principled BSDF']
rough_variation(nt, P, None, 40, 0.35)
tcn = node(nt, 'ShaderNodeTexCoord', (-1200, 300)); sx = node(nt, 'ShaderNodeSeparateXYZ', (-1000, 300))
nt.links.new(tcn.outputs['Object'], sx.inputs[0])
nz = node(nt, 'ShaderNodeTexNoise', (-1000, 0), Scale=60.0, Detail=8.0)
nt.links.new(tcn.outputs['Object'], nz.inputs['Vector'])
# toe cap and heel counter in a soft grey suede, grime near the sole
cap = nt.nodes.new('ShaderNodeMath'); cap.operation = 'GREATER_THAN'; cap.inputs[1].default_value = 0.205
nt.links.new(sx.outputs['Y'], cap.inputs[0])
heel = nt.nodes.new('ShaderNodeMath'); heel.operation = 'LESS_THAN'; heel.inputs[1].default_value = 0.045
nt.links.new(sx.outputs['Y'], heel.inputs[0])
pan = nt.nodes.new('ShaderNodeMath'); pan.operation = 'ADD'
nt.links.new(cap.outputs[0], pan.inputs[0]); nt.links.new(heel.outputs[0], pan.inputs[1])
mx = node(nt, 'ShaderNodeMix', (-500, 300)); mx.data_type = 'RGBA'
mx.inputs[6].default_value = (0.74, 0.73, 0.70, 1); mx.inputs[7].default_value = (0.36, 0.37, 0.40, 1)
nt.links.new(pan.outputs[0], mx.inputs['Factor'])
low = nt.nodes.new('ShaderNodeMapRange'); low.inputs['From Min'].default_value = 0.045; low.inputs['From Max'].default_value = 0.02
nt.links.new(sx.outputs['Z'], low.inputs['Value'])
gm = nt.nodes.new('ShaderNodeMath'); gm.operation = 'MULTIPLY'
nt.links.new(low.outputs[0], gm.inputs[0]); nt.links.new(nz.outputs['Fac'], gm.inputs[1])
mx2 = node(nt, 'ShaderNodeMix', (-250, 300)); mx2.data_type = 'RGBA'
nt.links.new(gm.outputs[0], mx2.inputs['Factor']); nt.links.new(mx.outputs[2], mx2.inputs[6])
mx2.inputs[7].default_value = (0.28, 0.25, 0.21, 1)
nt.links.new(mx2.outputs[2], P.inputs['Base Color'])
m_mid = mat('midsole', (0.80, 0.78, 0.72), 0.62)
rough_variation(m_mid.node_tree, m_mid.node_tree.nodes['Principled BSDF'], None, 30, 0.3)
m_out = mat('outsole', (0.10, 0.10, 0.11), 0.8)
m_lace = mat('lace', (0.82, 0.81, 0.78), 0.8, **{'Sheen Weight': 0.3})
m_tab = mat('heeltab', (0.05, 0.08, 0.20), 0.5)
LEN, SOLE = 0.255, 0.028


def half_w(t):
    pts = [(0.0, 0.034), (0.25, 0.036), (0.5, 0.040), (0.72, 0.050), (0.88, 0.046), (1.0, 0.036)]
    for (t0, w0), (t1, w1) in zip(pts, pts[1:]):
        if t <= t1:
            return w0 + (w1 - w0) * (t - t0) / (t1 - t0)
    return pts[-1][1]


def top_h(t):
    pts = [(0.0, 0.072), (0.2, 0.074), (0.5, 0.078), (0.7, 0.056), (0.85, 0.044), (1.0, 0.034)]
    for (t0, w0), (t1, w1) in zip(pts, pts[1:]):
        if t <= t1:
            return w0 + (w1 - w0) * (t - t0) / (t1 - t0)
    return pts[-1][1]


def spring(t):                                  # toe and heel lift off the ground a little
    return 0.020 * max(0.0, (t - 0.80) / 0.2) ** 2 + 0.006 * max(0.0, (0.08 - t) / 0.08) ** 2


def sneaker(name, at, rz, on_side):
    root = link(bpy.data.objects.new(name, None))
    # sole: shoe outline extruded, toe spring, bevelled
    bm = bmesh.new(); ring = []
    N = 72
    for k in range(N):
        a = 2 * math.pi * k / N
        t = 0.5 - 0.5 * math.cos(a)                     # 0 heel .. 1 toe .. 0
        sgn = 1 if a < math.pi else -1
        r = math.sqrt(max(0.0, 1 - (2 * t - 1) ** 8))
        x = sgn * half_w(t) * r * 1.06 - 0.010 * t * t
        ring.append(bm.verts.new((x, t * LEN, spring(t))))
    ring_co = [v.co.copy() for v in ring]
    f = bm.faces.new(ring)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, SOLE), verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm_bevel(bm, 0.005, 3, 40)
    so_ = mesh_obj(name + '_sole', bm, m_mid); so_.parent = root
    smooth_by_angle(so_, 40)
    # outsole: thin dark layer under it
    bm = bmesh.new(); ring2 = [bm.verts.new((c.x * 0.985, c.y * 0.99 + 0.0015, spring(c.y / LEN) - 0.004)) for c in ring_co]
    f = bm.faces.new(ring2)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, 0.005), verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm_bevel(bm, 0.0015, 2, 40)
    ou = mesh_obj(name + '_out', bm, m_out); ou.parent = root
    # upper: a sphere bent into a shoe last, collar opening cut out
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co
        t = (y + 1) / 2
        X = x * half_w(t) * 0.98 - 0.010 * t * t
        Z = SOLE - 0.004 + spring(t) + (max(z, 0.0) ** 0.85) * top_h(t) if z > 0 else SOLE - 0.004 + spring(t) + z * 0.004
        v.co = Vector((X, t * LEN, Z))
        v.normal_update()
    dead = []
    for fc in bm.faces:
        cc = fc.calc_center_median(); t = cc.y / LEN
        if cc.z > SOLE + 0.03 and ((t - 0.20) / 0.135) ** 2 + (cc.x / 0.022) ** 2 < 1.0:
            dead.append(fc)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    for _ in range(8):                                  # relax the stair-stepped collar edge
        bnd = [v for v in bm.verts if v.is_boundary]
        new = {}
        for v in bnd:
            nb_ = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb_) == 2:
                new[v] = v.co * 0.4 + (nb_[0].co + nb_[1].co) * 0.3
        for v, co in new.items():
            v.co = co
    up = mesh_obj(name + '_upper', bm, m_up); up.parent = root
    for p in up.data.polygons:
        p.use_smooth = True
    s_ = up.modifiers.new('s', 'SOLIDIFY'); s_.thickness = 0.003; s_.offset = -1
    up.modifiers.new('sub', 'SUBSURF').render_levels = 2
    # tongue: a padded flap rising out of the front of the opening
    tg = slab(name + '_tongue', 0.044, 0.075, 0.006, 0.018, m_up, bevel=0.002); tg.parent = root
    tg.location = (-0.003, 0.105, SOLE + 0.066); tg.rotation_euler = (math.radians(-55), 0, 0)
    # laces across the vamp, and the two loose ends
    for k, t in enumerate((0.47, 0.53, 0.59, 0.65, 0.71)):
        h = SOLE - 0.004 + spring(t) + top_h(t) * 0.97 + 0.0015
        lc = cyl(f'{name}_lace{k}', 0.0020, 2 * half_w(t) * 0.40, (-0.010 * t * t, t * LEN, h), m_lace, verts=8,
                 rot=(0, math.radians(90), math.radians(8 * (-1) ** k)))
        lc.parent = root
    for sgn in (-1, 1):
        cu = bpy.data.curves.new('lace_end', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0021; cu.resolution_u = 12
        sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
        t0 = 0.47; h0 = SOLE + top_h(t0) * 0.98
        pts = [(sgn * 0.006, t0 * LEN, h0), (sgn * 0.045, t0 * LEN - 0.02, h0 - 0.03), (sgn * (0.07 + 0.02 * sgn), t0 * LEN - 0.05, 0.004)]
        for b_, p_ in zip(sp.bezier_points, pts):
            b_.co = p_; b_.handle_left_type = b_.handle_right_type = 'AUTO'
        le = link(bpy.data.objects.new(name + '_laceend', cu)); le.parent = root; cu.materials.append(m_lace)
    tab = box(name + '_tab', (0.016, 0.006, 0.028), (0, -0.002, SOLE + 0.055), m_tab, bevel=0.002); tab.parent = root
    # place: on its side if kicked over, resting on the floor
    root.rotation_euler = (0, math.radians(84) if on_side else 0, rz)
    root.location = (at[0], at[1], 0.0)
    bpy.context.view_layer.update()
    lo = min((ch.matrix_world @ v.co).z for ch in root.children if ch.type == 'MESH' for v in ch.data.vertices)
    root.location.z -= lo - 0.0005
    return root


from mathutils.kdtree import KDTree


def kd_of(objs):
    pts = [(c.matrix_world @ v.co) for c in objs for v in c.data.vertices]
    kd = KDTree(len(pts))
    for i_, p_ in enumerate(pts):
        kd.insert((p_.x, p_.y, 0.0), i_)
    kd.balance()
    return kd


def meshes_of(o):
    return [o] if o.type == 'MESH' else [c for c in o.children_recursive if c.type == 'MESH']


def place_clear(o, kd, tol, reach=0.30):
    """Move a prop to the nearest spot (searching outward from where it was put) where no part of it comes within
    tol, in plan, of anything in kd: nothing on the floor cuts into anything else."""
    base = o.location.copy()
    offs = sorted(((dx * 0.015, dy * 0.015) for dx in range(-20, 21) for dy in range(-20, 21)), key=lambda p: p[0] ** 2 + p[1] ** 2)
    for dx, dy in offs:
        if dx * dx + dy * dy > reach * reach:
            break
        o.location = base + Vector((dx, dy, 0))
        bpy.context.view_layer.update()
        pts = [(c.matrix_world @ v.co) for c in meshes_of(o) for v in c.data.vertices]
        if not any(kd.find((p_.x, p_.y, 0.0))[2] < tol for p_ in pts):
            break
    else:
        dx = dy = None
    print(o.name, 'placed at', tuple(round(c, 3) for c in o.location), flush=True)


bpy.context.view_layer.update()
sB = sneaker('sneaker_B', *SHOE_B)
place_clear(sB, kd_of([hd, pk, O['apron']]), 0.02)
sA = sneaker('sneaker_A', *SHOE_A)
place_clear(sA, kd_of([hd, pk, O['apron']] + meshes_of(sB)), 0.02)

# slides: under the bed now
for n, loc, rz in (('slide_L', (0.62, 2.47, 0.014), 0.3), ('slide_R', (0.80, 2.42, 0.014), 2.0)):
    if n in O:
        O[n].location = loc; O[n].rotation_euler.z = rz

# ------------------------------------------------------------------ backpack: face down in the light, straps up
bag = O['backpack']
for ch in list(bag.children):
    bpy.data.objects.remove(ch, do_unlink=True)
bag.rotation_euler = BAG_ROT
m_bag, m_strap = bpy.data.materials['bag'], bpy.data.materials['strap']
# navy, not silky: the old sheen read grey in the warm light
for n_ in m_bag.node_tree.nodes:
    if n_.bl_idname == 'ShaderNodeMix' and n_.blend_type == 'MULTIPLY':
        n_.inputs[7].default_value = (0.022, 0.035, 0.085, 1)
m_bag.node_tree.nodes['Principled BSDF'].inputs['Sheen Weight'].default_value = 0.05
zl = box('bag_zipline', (0.004, 0.003, 0.34), (0.148, 0.0, 0.0), mat('zip', (0.01, 0.01, 0.012), 0.35), bevel=0.001); zl.parent = bag
zp = box('bag_zip', (0.004, 0.011, 0.026), (0.152, 0.0, 0.17), m_metal, bevel=0.0015); zp.parent = bag

def ribbon(name, pts_local, width, mat_, thick=0.007):
    """Flat padded strap following a smooth path (bag-local points), resting on the floor."""
    cu = bpy.data.curves.new('tmp', 'CURVE'); cu.dimensions = '3D'; cu.resolution_u = 10
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts_local) - 1)
    for b_, p_ in zip(sp.bezier_points, pts_local):
        b_.co = BW @ Vector(p_); b_.handle_left_type = b_.handle_right_type = 'AUTO'
    tmp = link(bpy.data.objects.new('tmp', cu))
    dg = bpy.context.evaluated_depsgraph_get()
    pm = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    pl = [v.co.copy() for v in pm.vertices]
    bpy.data.objects.remove(tmp, do_unlink=True); bpy.data.curves.remove(cu); bpy.data.meshes.remove(pm)
    bm = bmesh.new(); prev = None
    for k, p in enumerate(pl):
        p.z = max(p.z, thick / 2 + 0.001)
        tng = (pl[min(k + 1, len(pl) - 1)] - pl[max(k - 1, 0)]).normalized()
        sd = tng.cross(Vector((0, 0, 1))).normalized() * width / 2
        a, b = bm.verts.new(p - sd), bm.verts.new(p + sd)
        if prev:
            bm.faces.new((prev[0], prev[1], b, a))
        prev = (a, b)
    o = mesh_obj(name, bm, mat_)
    s_ = o.modifiers.new('s', 'SOLIDIFY'); s_.thickness = thick; s_.offset = 0
    o.modifiers.new('sub', 'SUBSURF').render_levels = 2
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# face down: the padded shoulder straps lie across the back, one has slid off onto the floor.
# The bag must not cut into the hoodie or the sneakers: start at BAG_AT and slide it away until it clears them by 4 cm.
obst = [hd, pk] + [c for n_ in ('sneaker_A', 'sneaker_B') for c in O[n_].children if c.type == 'MESH']
opts = [(c.matrix_world @ v.co) for c in obst for v in c.data.vertices]
kd = KDTree(len(opts))
for i_, p_ in enumerate(opts):
    kd.insert((p_.x, p_.y, 0.0), i_)
kd.balance()
at = Vector(BAG_AT)
for attempt in range(40):
    bag.location = at
    bpy.context.view_layer.update()
    BW = bag.matrix_world.copy()
    parts = [ribbon('bag_strap', [(-0.06, 0.105, 0.17), (-0.075, 0.118, 0.08), (-0.088, 0.122, -0.02), (-0.08, 0.112, -0.12),
                                  (-0.10, 0.10, -0.19)], 0.055, m_strap),
             ribbon('bag_strap', [(0.06, 0.105, 0.17), (0.13, 0.112, 0.11), (0.20, 0.03, 0.03), (0.25, -0.110, -0.05),
                                  (0.19, -0.116, -0.16)], 0.055, m_strap),
             ribbon('bag_handle', [(-0.03, 0.06, 0.205), (0.0, 0.07, 0.25), (0.03, 0.06, 0.205)], 0.022, m_strap, 0.004)]
    pts_ = [BW @ v.co for v in bag.data.vertices] + [v.co.copy() for o_ in parts for v in o_.data.vertices]
    hits = sum(1 for p_ in pts_ if kd.find((p_.x, p_.y, 0.0))[2] < 0.04)
    if hits == 0:
        break
    for o_ in parts:
        bpy.data.objects.remove(o_, do_unlink=True)
    at += Vector((0.016, -0.008, 0.0))
print('backpack at', tuple(round(c, 3) for c in at), 'after', attempt, 'moves', flush=True)

def at_bag(p, z):
    w = BW @ Vector(p)
    return (w.x, w.y, z)


# what spilled out of the open top: notebooks, charger, earbuds, the receipt
mouth = BW @ Vector((0, 0, 0.22))
# it slid out of the open top and across the floor toward the light
spill = {'nb_spill': ((1.47, 1.27), 0.006, 0.45), 'nb_spill2': ((1.53, 1.33), 0.013, -0.35), 'brick': ((1.62, 1.18), 0.014, 0.8),
         'earbuds_case': ((1.36, 1.42), 0.0, 0.3), 'receipt': ((1.33, 1.14), 0.0012, 1.1)}
for n, ((x, y), z, rz) in spill.items():
    if n in O:
        O[n].location = (x, y, z); O[n].rotation_euler = (0, 0, rz)
if 'coil_cable' in O:
    O['coil_cable'].location = (1.70 - 2.40, 1.12 - 1.72, 0)
bpy.context.view_layer.update()
solid = [hd, pk, O['apron']] + meshes_of(sA) + meshes_of(sB) + [bag] + [o for o in O if o.name.startswith(('bag_strap', 'bag_handle'))]
placed = []
for n in ('nb_spill2', 'nb_spill', 'brick', 'earbuds_case', 'receipt'):
    if n in O:
        place_clear(O[n], kd_of(solid + placed), 0.012)
        placed.append(O[n])

# ------------------------------------------------------------------ bed: softer pillow, readable empty charger cable
pw = O['pillow']
sm = pw.modifiers.new('soft', 'SMOOTH'); sm.factor = 0.8; sm.iterations = 8
pw.modifiers.move(len(pw.modifiers) - 1, 0)
kill('cable', 'usbc_plug', 'usbc_tip')
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()


def on_sheet(x, y, r=0.0019):
    hit, loc, *_ = sc.ray_cast(dg, Vector((x, y, MZ1 + 0.3)), Vector((0, 0, -1)))
    return Vector((x, y, (loc.z if hit else MZ1) + r))


# from the outlet behind the head of the bed, over the mattress corner, across the sheet; the plug lies by the pillow,
# its LED still lit, nothing on the end of it
END = on_sheet(0.83, 3.80, 0.0031)
d = Vector((-0.30, -0.95, 0)).normalized()                 # the way the plug points
pts = [Vector((0.95, RD - 0.032, 0.787)), Vector((0.94, RD - 0.07, 0.70)), on_sheet(0.93, 4.20), on_sheet(0.90, 4.03),
       on_sheet(0.88, 3.92), END - d * 0.03, END]
cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0019; cu.bevel_resolution = 3; cu.resolution_u = 24
sp = cu.splines.new('BEZIER')
sp.bezier_points.add(len(pts) - 1)
for b_, p_ in zip(sp.bezier_points, pts):
    b_.co = p_; b_.handle_left_type = b_.handle_right_type = 'AUTO'
cable = link(bpy.data.objects.new('cable', cu)); cu.materials.append(bpy.data.materials['cable_m'])
m_wp = bpy.data.materials['white_plastic']
plug_root = link(bpy.data.objects.new('usbc_end', None)); plug_root.location = END
plug_root.rotation_euler = (-d).to_track_quat('Z', 'Y').to_euler()       # local -Z points along d
for part in (cyl('usbc_relief', 0.0030, 0.010, (0, 0, -0.004), m_wp, verts=16),
             cyl('usbc_led', 0.0034, 0.0022, (0, 0, -0.0095), emit_mat('led_m', (0.55, 0.78, 1.0), 60.0), verts=20),
             box('usbc_plug', (0.0085, 0.0062, 0.020), (0, 0, -0.021), m_wp, bevel=0.0025),
             box('usbc_tip', (0.0084, 0.0026, 0.0065), (0, 0, -0.0345), bpy.data.materials['alu'], bevel=0.0012)):
    part.parent = plug_root
bpy.ops.object.light_add(type='POINT', location=END + d * 0.0095 + Vector((0, 0, 0.004))); ll = bpy.context.object
ll.name = 'L_led'; ll.data.energy = 0.03; ll.data.shadow_soft_size = 0.002; ll.data.color = (0.55, 0.78, 1.0)
ll.visible_camera = False

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'room_x.blend'))
print('saved room_x.blend', flush=True)
