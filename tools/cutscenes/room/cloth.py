# Cloth simulations for the soft things in the room (comforter, pillow with a head dent, hoodie, work apron).
# Runs the sims against simple collision proxies and saves the settled meshes to <ROOM_WORK>/cloth.blend.
# Usage: blender --background --python cloth.py
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

clear()
sc = bpy.context.scene
sc.frame_start = 1


def collider(o, outer=0.004, friction=8):
    m = o.modifiers.new('col', 'COLLISION')
    o.collision.thickness_outer = outer; o.collision.cloth_friction = friction
    return o


def run(objs, frames):
    sc.frame_end = frames
    for o in objs:
        o.modifiers['cloth'].point_cache.frame_end = frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
        if f % 10 == 0:
            print('  frame', f, flush=True)


def cloth(o, mass=0.3, tension=15, bend=0.5, self_col=True, quality=6, pressure=0.0, shrink=0.0, friction=8):
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings
    s.quality = quality; s.mass = mass
    s.tension_stiffness = tension; s.compression_stiffness = tension; s.shear_stiffness = tension * 0.5
    s.bending_stiffness = bend; s.air_damping = 1.5
    s.shrink_min = shrink
    if pressure:
        s.use_pressure = True; s.uniform_pressure_force = pressure
    c = m.collision_settings
    c.distance_min = 0.004; c.collision_quality = 3; c.friction = friction
    c.use_self_collision = self_col; c.self_distance_min = 0.004; c.self_friction = 8
    return m


def grid_obj(name, nx, ny, sx, sy, inside=None, layers=1, gap=0.01):
    """Flat grid (optionally masked by inside(x,y)) with UVs = flat coords in metres.
    layers=2 builds a closed two-sided shell (front + back joined at the outline) like a garment."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
    V = {}
    def v(i, j, k):
        key = (i, j, k)
        if key not in V:
            x = -sx / 2 + sx * i / nx; y = -sy / 2 + sy * j / ny
            V[key] = bm.verts.new((x, y, (gap / 2 if k == 0 else -gap / 2) if layers == 2 else 0.0))
        return V[key]
    for k in range(layers):
        for i in range(nx):
            for j in range(ny):
                cx = -sx / 2 + sx * (i + 0.5) / nx; cy = -sy / 2 + sy * (j + 0.5) / ny
                if inside and not inside(cx, cy):
                    continue
                q = [v(i, j, k), v(i + 1, j, k), v(i + 1, j + 1, k), v(i, j + 1, k)]
                f = bm.faces.new(q if k == 0 else q[::-1])
                for l in f.loops:
                    l[uv].uv = (l.vert.co.x + (0 if k == 0 else 3.0), l.vert.co.y)
    if layers == 2:
        bm.edges.ensure_lookup_table()
        inv = {id(vv): key for key, vv in V.items()}
        for e in list(bm.edges):
            if e.is_boundary:
                a, b = e.verts
                ka, kb = inv[id(a)], inv[id(b)]
                if ka[2] == 0 and kb[2] == 0:
                    a2, b2 = V[(ka[0], ka[1], 1)], V[(kb[0], kb[1], 1)]
                    try:
                        bm.faces.new((a, b, b2, a2))
                    except ValueError:
                        pass
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me))


def fold(o, axis_pt, axis_dir, angle, side, lift=0.03):
    """Rotate every vertex on one side of a line (in XY) by angle around that line: a cloth fold."""
    ap = Vector(axis_pt); ad = Vector(axis_dir).normalized()
    n = Vector((-ad.y, ad.x, 0))
    R = Matrix.Rotation(angle * side, 3, ad)
    for v in o.data.vertices:
        p = v.co.copy()
        d = (p - ap).dot(n)
        if d * side > 0:
            q = R @ (p - ap) + ap
            q.z += lift * min(1.0, abs(d) * 10)
            v.co = q


def recentre(o, x, y):
    import mathutils
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2; cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    o.location.x += x - cx; o.location.y += y - cy


def jiggle(o, amp, scale, seed):
    for v in o.data.vertices:
        p = v.co * scale + Vector((seed, seed * 2, seed * 3))
        v.co += Vector((noise.noise(p), noise.noise(p + Vector((5, 0, 0)))*1.0, noise.noise(p + Vector((0, 9, 0))))) * amp


# ---------- colliders (match build.py) ----------
floor = box('floor_col', (6, 6, 0.1), (RW / 2, RD / 2, -0.05), bevel=0); collider(floor)
mat_w, mat_l = BED['x1'] - BED['x0'], BED['y1'] - BED['y0']
mcx, mcy = (BED['x0'] + BED['x1']) / 2, (BED['y0'] + BED['y1']) / 2
mattress = box('mattress_col', (mat_w, mat_l, MZ1 - MZ0), (mcx, mcy, (MZ0 + MZ1) / 2), bevel=0.04, segs=4); collider(mattress, 0.006)
frame = box('frame_col', (mat_w + 0.04, mat_l + 0.04, 0.12), (mcx, mcy, MZ0 - 0.06), bevel=0.005); collider(frame)
wallL = box('wall_col', (0.1, 6, 3), (-0.05, RD / 2, 1.5), bevel=0); collider(wallL)
wallB = box('wallb_col', (6, 0.1, 3), (RW / 2, RD + 0.05, 1.5), bevel=0); collider(wallB)
night = box('night_col', (NIGHT['x1'] - NIGHT['x0'], NIGHT['y1'] - NIGHT['y0'], NIGHT['z']),
            ((NIGHT['x0'] + NIGHT['x1']) / 2, (NIGHT['y0'] + NIGHT['y1']) / 2, NIGHT['z'] / 2), bevel=0.01); collider(night)

out = []

# ---------- pillow: inflated case, then a head pressed into it ----------
print('pillow', flush=True)
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(0.64, 0.44, 0.05), verts=bm.verts)
bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=14, use_grid_fill=True)
me = bpy.data.meshes.new('pillow'); bm.to_mesh(me); bm.free()
pillow = link(bpy.data.objects.new('pillow', me))
pillow.location = (0.50, 4.02, MZ1 + 0.06); pillow.rotation_euler = (0, 0, math.radians(-7))
cloth(pillow, mass=0.25, tension=25, bend=2, self_col=False, quality=8, pressure=9)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.105, location=(0.45, 3.98, MZ1 + 0.45)); head = bpy.context.object
head.scale = (1, 1.25, 1)
collider(head, 0.004)
head.keyframe_insert('location', frame=1)
head.location.z = MZ1 + 0.45; head.keyframe_insert('location', frame=25)
head.location.z = MZ1 + 0.105 + 0.045; head.keyframe_insert('location', frame=55)
run([pillow], 62)
apply_mods(pillow); bpy.data.objects.remove(head)
collider(pillow, 0.004)
out.append(pillow)

# ---------- comforter: thrown back toward the foot, twisted, half off the open side ----------
print('comforter', flush=True)
cf = grid_obj('comforter', 58, 76, 1.72, 2.26)
cf.location = (0.74, 2.98, MZ1 + 0.10)
# kicked-off heap: accordion folds along the length (arc length preserved) whose phase drifts across the width (twist)
def wave_table(A, lam, smax):
    tab = [(0.0, 0.0)]; y = 0.0; s_ = 0.0; dy = 0.001
    while s_ < smax:
        z0 = A * math.sin(2 * math.pi * y / lam); z1 = A * math.sin(2 * math.pi * (y + dy) / lam)
        s_ += math.hypot(dy, z1 - z0); y += dy; tab.append((s_, y))
    return tab
tab = wave_table(0.075, 0.24, 2.4)
def y_of(sv):
    lo, hi = 0, len(tab) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if tab[mid][0] < sv: lo = mid
        else: hi = mid
    return tab[lo][1]
for v in cf.data.vertices:
    x, y = v.co.x, v.co.y
    sv = y + 1.13
    yy = y_of(sv); ph = 1.6 * x                       # phase drift across the width
    z = 0.075 * math.sin(2 * math.pi * yy / 0.24 + ph) * (0.6 + 0.4 * math.cos(1.3 * x))
    v.co = Vector((x * 0.88, yy - 0.62 + 0.18 * x, z + 0.02 * noise.noise(Vector((x, y, 0)) * 4)))
fold(cf, (0, 0.30, 0), (1, -0.35, 0), math.radians(150), +1, lift=0.06)   # head end flipped back over the heap
for v in cf.data.vertices:   # keep the wall side out of the wall
    wx = v.co.x + cf.location.x
    if wx < 0.05:
        v.co.x += (0.05 - wx); v.co.z += (0.05 - wx) * 0.5
pin = cf.vertex_groups.new(name='pin')
pin.add([v.index for v in cf.data.vertices if v.co.z < -0.05 and v.co.x + cf.location.x < 0.45], 1.0, 'REPLACE')
cloth(cf, mass=0.5, tension=10, bend=0.3, quality=12, friction=15)
cf.modifiers['cloth'].settings.vertex_group_mass = 'pin'
cf.modifiers['cloth'].collision_settings.collision_quality = 5
cf.modifiers['cloth'].collision_settings.distance_min = 0.006
run([cf], 60)
apply_mods(cf)
out.append(cf)

# ---------- hoodie: two-layer garment shell, sleeve folded, dropped on the floor ----------
print('hoodie', flush=True)
def hoodie_in(x, y):
    if -0.27 < x < 0.27 and -0.36 < y < 0.30:
        return True
    ax = abs(x)  # sleeves straight out, tapering to the cuff
    if 0.25 < ax < 0.80:
        t = (ax - 0.25) / 0.55
        top = 0.27 - t * 0.04; bot = 0.03 + t * 0.07
        return bot < y < top
    if abs(x) < 0.16 and 0.28 <= y < 0.60:   # hood, rounded
        return (x / 0.16) ** 2 + ((y - 0.40) / 0.21) ** 2 < 1.0 or y < 0.40
    return False
hd = grid_obj('hoodie', 80, 50, 1.62, 1.0, hoodie_in, layers=2, gap=0.03)
fold(hd, (0.30, 0, 0), (0, 1, 0), math.radians(150), +1, lift=0.04)     # right sleeve over the body
fold(hd, (0, 0.30, 0), (1, 0, 0), math.radians(120), +1, lift=0.03)    # hood flopped forward
fold(hd, (-0.45, 0, 0), (0.3, 1, 0), math.radians(70), -1, lift=0.02)   # left sleeve twisted under
jiggle(hd, 0.03, 4.0, 3.1)
hd.location = (1.52, 1.78, 0.22); hd.rotation_euler = (0, 0, math.radians(-28))
bpy.ops.object.select_all(action='DESELECT'); hd.select_set(True); bpy.context.view_layer.objects.active = hd
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
cloth(hd, mass=0.35, tension=12, bend=0.6, quality=6, friction=10)
run([hd], 60)
apply_mods(hd); recentre(hd, 1.42, 1.86)
out.append(hd)

# ---------- work apron with neck strap and ties ----------
print('apron', flush=True)
def apron_in(x, y):
    if -0.30 < x < 0.30 and -0.42 < y < 0.12:
        return True
    if -0.16 < x < 0.16 and 0.12 <= y < 0.36:      # bib
        return True
    if 0.12 < abs(x) < 0.16 and 0.36 <= y < 0.62:  # neck strap sides
        return True
    if abs(x) < 0.16 and 0.58 <= y < 0.62:
        return True
    if 0.30 <= abs(x) < 0.78 and -0.02 < y < 0.02:  # waist ties
        return True
    return False
ap = grid_obj('apron', 104, 70, 1.56, 1.05, apron_in)
# dropped in a heap: length-preserving ripples both ways (like it was balled up), one loose fold, noise
tx_ = wave_table(0.035, 0.11, 2.0); ty_ = wave_table(0.03, 0.13, 2.0)
def lookup(tab, sv):
    lo, hi = 0, len(tab) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if tab[mid][0] < sv: lo = mid
        else: hi = mid
    return tab[lo][1]
for v in ap.data.vertices:
    x, y = v.co.x, v.co.y
    xx = math.copysign(lookup(tx_, abs(x)), x); yy = math.copysign(lookup(ty_, abs(y)), y)
    z = 0.035 * math.sin(2 * math.pi * xx / 0.11 + 0.7 * y * 9) + 0.03 * math.sin(2 * math.pi * yy / 0.13 + 1.3)
    v.co = Vector((xx, yy, z))
fold(ap, (0, -0.06, 0), (1, 0.4, 0), math.radians(150), -1, lift=0.05)
jiggle(ap, 0.025, 6.0, 8.2)
ap.location = (1.98, 1.30, 0.16); ap.rotation_euler = (0, 0, math.radians(35))
bpy.ops.object.select_all(action='DESELECT'); ap.select_set(True); bpy.context.view_layer.objects.active = ap
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
cloth(ap, mass=0.2, tension=15, bend=0.2, quality=6)
run([ap], 50)
apply_mods(ap); recentre(ap, 2.08, 1.02)
out.append(ap)

# Save only the settled cloth.
for o in list(bpy.data.objects):
    if o not in out:
        bpy.data.objects.remove(o)
for o in out:
    o.modifiers.clear()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'cloth.blend'))
print('saved cloth')
