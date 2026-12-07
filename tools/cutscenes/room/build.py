# Builds the dorm room (geometry, materials, practical lights, haze) and saves <ROOM_WORK>/room.blend.
# Needs fetch.py assets, images.py output and cloth.blend from cloth.py.
# Usage: blender --background --python build.py
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, Euler, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

clear()
sc = bpy.context.scene
R = random.Random(11)
I = lambda f: os.path.join(IMG, f)
M = lambda f: os.path.join(ASSETS, 'models', f)

world_ref = link(bpy.data.objects.new('world_ref', None))

# ---------------------------------------------------------------- materials
m_wall = pbr('wall_paint', 'concrete_block_wall', size=1.6, tint=(0.62, 0.60, 0.55), diff_mix=0.18,
             rough=(0.42, 0.75), nor=0.9, ref=world_ref, disp_bump=0.004)
m_floor = pbr('floor', 'laminate_floor_02', size=1.8, tint=(0.80, 0.74, 0.66), sat=0.75, rough=(0.22, 0.6),
              nor=0.6, ref=world_ref, rough_var=0.35)
m_ceil = mat('ceiling', (0.62, 0.62, 0.6), 0.85)
m_trim = mat('trim', (0.55, 0.53, 0.48), 0.38); rough_variation(m_trim.node_tree, m_trim.node_tree.nodes['Principled BSDF'], None, 8, 0.3)
m_oak = pbr('oak', 'oak_veneer_01', size=0.9, tint=(0.95, 0.82, 0.66), rough=(0.28, 0.55), nor=0.4, rough_var=0.35)
m_door = pbr('door_wood', 'oak_veneer_01', size=1.2, tint=(0.62, 0.45, 0.32), rough=(0.3, 0.5), nor=0.4)
m_alu = mat('alu', (0.72, 0.72, 0.74), 0.32, 1.0); rough_variation(m_alu.node_tree, m_alu.node_tree.nodes['Principled BSDF'], None, 30, 0.4)
m_blind = mat('blind', (0.70, 0.69, 0.66), 0.42); rough_variation(m_blind.node_tree, m_blind.node_tree.nodes['Principled BSDF'], None, 12, 0.35)
m_dark = mat('dark_plastic', (0.025, 0.025, 0.027), 0.42); rough_variation(m_dark.node_tree, m_dark.node_tree.nodes['Principled BSDF'], None, 25, 0.35)
m_black_gloss = mat('black_gloss', (0.01, 0.01, 0.012), 0.12)
m_chrome = mat('chrome', (0.92, 0.92, 0.92), 0.07, 1.0); rough_variation(m_chrome.node_tree, m_chrome.node_tree.nodes['Principled BSDF'], None, 40, 0.8)
m_porc = mat('porcelain', (0.80, 0.80, 0.78), 0.06, **{'Coat Weight': 0.3}); rough_variation(m_porc.node_tree, m_porc.node_tree.nodes['Principled BSDF'], None, 18, 0.6)
m_mirror = mat('mirror', (0.9, 0.9, 0.9), 0.02, 1.0)
m_white_plastic = mat('white_plastic', (0.72, 0.72, 0.70), 0.35)
m_paper = mat('paper', (0.78, 0.78, 0.75), 0.7, **{'Subsurface Weight': 0.15}); m_paper.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (0.002, 0.002, 0.002)
m_vinyl = mat('mattress_vinyl', (0.04, 0.10, 0.22), 0.32)
m_sheet = pbr('sheet', 'stretch_poplin', size=0.25, tint=(0.70, 0.69, 0.66), diff_mix=0.0, rough=(0.75, 0.95), nor=0.6, coord='OBJECT', sheen=0.4)
m_pillowcase = pbr('pillowcase', 'stretch_poplin', size=0.25, tint=(0.66, 0.66, 0.64), diff_mix=0.0, rough=(0.75, 0.95), nor=0.6, sheen=0.4)
m_comf = pbr('comforter', 'knitted_fleece', size=0.35, tint=(0.075, 0.085, 0.12), diff_mix=0.0, rough=(0.7, 0.95), nor=1.0, coord='UV', box=False, sheen=0.6)
m_hoodie = pbr('hoodie', 'jogging_melange', size=0.35, tint=(0.92, 0.92, 0.95), val=0.85, rough=(0.75, 0.95), nor=1.0, coord='UV', box=False, sheen=0.5)
m_apron = pbr('apron', 'denim_fabric', size=0.3, tint=(0.04, 0.13, 0.08), diff_mix=0.12, rough=(0.7, 0.9), nor=0.8, coord='UV', box=False, sheen=0.3)
m_rug = pbr('rug', 'dirty_carpet', size=0.6, tint=(0.48, 0.44, 0.39), diff_mix=0.35, rough=(0.85, 1.0), nor=1.2, disp_bump=0.004, sheen=0.5)
m_bag = pbr('bag', 'stretch_poplin', size=0.08, tint=(0.035, 0.04, 0.06), diff_mix=0.0, rough=(0.5, 0.7), nor=0.8, sheen=0.25)
m_strap = mat('strap', (0.02, 0.022, 0.03), 0.6)
m_laptop = mat('laptop', (0.28, 0.28, 0.30), 0.3, 1.0, **{'Anisotropic': 0.4}); rough_variation(m_laptop.node_tree, m_laptop.node_tree.nodes['Principled BSDF'], None, 30, 0.35)
m_glass = bpy.data.materials.new('window_glass'); m_glass.use_nodes = True
nt = m_glass.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
tr = node(nt, 'ShaderNodeBsdfTransparent', (-300, 100)); tr.inputs['Color'].default_value = (0.88, 0.92, 0.90, 1)
gl = node(nt, 'ShaderNodeBsdfGlossy', (-300, -100), Roughness=0.03)
fr = node(nt, 'ShaderNodeFresnel', (-300, 250), IOR=1.52)
mx = node(nt, 'ShaderNodeMixShader', (0, 0))
nt.links.new(fr.outputs[0], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2])
lp = node(nt, 'ShaderNodeLightPath', (0, 300)); tr2 = node(nt, 'ShaderNodeBsdfTransparent', (0, -200))
mx2 = node(nt, 'ShaderNodeMixShader', (200, 0))
nt.links.new(lp.outputs['Is Shadow Ray'], mx2.inputs[0]); nt.links.new(mx.outputs[0], mx2.inputs[1]); nt.links.new(tr2.outputs[0], mx2.inputs[2])
nt.links.new(mx2.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
m_water = mat('water', (1, 1, 1), 0.0, **{'Transmission Weight': 1.0, 'IOR': 1.333})

# ---------------------------------------------------------------- shell
T = 0.15
box('floor', (RW + 0.6, RD + 0.6, 0.1), (RW / 2, RD / 2, -0.05), m_floor, bevel=0)
box('ceiling', (RW + 0.6, RD + 0.6, 0.1), (RW / 2, RD / 2, RH + 0.05), m_ceil, bevel=0)
box('wall_L', (T, RD + 0.3, RH), (-T / 2, RD / 2, RH / 2), m_wall, bevel=0)
box('wall_R', (T, RD + 0.3, RH), (RW + T / 2, RD / 2, RH / 2), m_wall, bevel=0)
# front wall with door opening
box('wall_F1', (DOOR['x0'] + T, T, RH), ((DOOR['x0'] - T) / 2, -T / 2, RH / 2), m_wall, bevel=0)
box('wall_F2', (RW - DOOR['x1'] + T, T, RH), ((DOOR['x1'] + RW + T) / 2, -T / 2, RH / 2), m_wall, bevel=0)
box('wall_F3', (DOOR['x1'] - DOOR['x0'], T, RH - DOOR['z1']), ((DOOR['x0'] + DOOR['x1']) / 2, -T / 2, (RH + DOOR['z1']) / 2), m_wall, bevel=0)
# back wall with window opening
W = WIN
box('wall_B1', (W['x0'] + T, T, RH), ((W['x0'] - T) / 2, RD + T / 2, RH / 2), m_wall, bevel=0)
box('wall_B2', (RW - W['x1'] + T, T, RH), ((W['x1'] + RW + T) / 2, RD + T / 2, RH / 2), m_wall, bevel=0)
box('wall_B3', (W['x1'] - W['x0'], T, W['z0']), ((W['x0'] + W['x1']) / 2, RD + T / 2, W['z0'] / 2), m_wall, bevel=0)
box('wall_B4', (W['x1'] - W['x0'], T, RH - W['z1']), ((W['x0'] + W['x1']) / 2, RD + T / 2, (RH + W['z1']) / 2), m_wall, bevel=0)
# baseboards (vinyl cove base, dark)
m_base = mat('cove_base', (0.035, 0.034, 0.033), 0.45)
box('base_L', (0.006, RD, 0.10), (0.003, RD / 2, 0.05), m_base, bevel=0.0015)
box('base_R', (0.006, RD, 0.10), (RW - 0.003, RD / 2, 0.05), m_base, bevel=0.0015)
box('base_B', (RW, 0.006, 0.10), (RW / 2, RD - 0.003, 0.05), m_base, bevel=0.0015)
box('base_F1', (DOOR['x0'], 0.006, 0.10), (DOOR['x0'] / 2, 0.003, 0.05), m_base, bevel=0.0015)
box('base_F2', (RW - DOOR['x1'], 0.006, 0.10), ((RW + DOOR['x1']) / 2, 0.003, 0.05), m_base, bevel=0.0015)

# door, frame, warm hallway behind it (light leaks under the door)
dw = DOOR['x1'] - DOOR['x0']
hinge = link(bpy.data.objects.new('door_hinge', None)); hinge.location = (DOOR['x1'] - 0.006, -0.0375, 0)
door = box('door', (dw - 0.012, 0.045, DOOR['z1'] - 0.016), (-(dw - 0.012) / 2, 0, 0.012 + (DOOR['z1'] - 0.016) / 2), m_door, bevel=0.002)
door.parent = hinge; hinge.rotation_euler.z = math.radians(-9)   # left ajar: a sliver of hallway light
for nm, sz, lc in [('jamb_L', (0.04, 0.16, DOOR['z1']), (DOOR['x0'] - 0.02 + 0.0, -0.075, DOOR['z1'] / 2)),
                   ('jamb_R', (0.04, 0.16, DOOR['z1']), (DOOR['x1'] + 0.02, -0.075, DOOR['z1'] / 2)),
                   ('jamb_T', (dw + 0.08, 0.16, 0.04), ((DOOR['x0'] + DOOR['x1']) / 2, -0.075, DOOR['z1'] + 0.02))]:
    box(nm, sz, lc, m_trim, bevel=0.003)
knob = cyl('door_lever', 0.009, 0.06, (-(dw - 0.09), 0.03, 1.0), m_alu, rot=(math.pi / 2, 0, 0), bevel=0.002); knob.parent = hinge
box('door_lever_arm', (0.11, 0.016, 0.016), (-(dw - 0.135), 0.058, 1.0), m_alu, bevel=0.004).parent = hinge
box('hall_floor', (5.0, 2.0, 0.1), ((DOOR['x0'] + DOOR['x1']) / 2, -1.15, -0.05), mat('hall_floor', (0.25, 0.22, 0.18), 0.35), bevel=0)
box('hall_wall', (5.0, 0.1, 2.6), ((DOOR['x0'] + DOOR['x1']) / 2, -2.0, 1.3), mat('hall_wall', (0.5, 0.45, 0.38), 0.7), bevel=0)
bpy.ops.object.light_add(type='AREA', location=(2.25, -1.45, 2.3)); hall = bpy.context.object
hall.name = 'L_hall'; hall.data.size = 0.6; hall.data.energy = 600; hall.data.color = (1.0, 0.68, 0.38)

# window: reveal, sill, frame, glass, mini blinds
yG = RD + 0.09
box('sill', (W['x1'] - W['x0'] + 0.10, 0.20, 0.025), ((W['x0'] + W['x1']) / 2, RD + 0.02, W['z0'] - 0.0125), m_trim, bevel=0.004)
fw = 0.045
for nm, sz, lc in [('wf_L', (fw, 0.07, W['z1'] - W['z0']), (W['x0'] + fw / 2, yG, (W['z0'] + W['z1']) / 2)),
                   ('wf_R', (fw, 0.07, W['z1'] - W['z0']), (W['x1'] - fw / 2, yG, (W['z0'] + W['z1']) / 2)),
                   ('wf_M', (0.035, 0.07, W['z1'] - W['z0']), ((W['x0'] + W['x1']) / 2, yG - 0.012, (W['z0'] + W['z1']) / 2)),
                   ('wf_B', (W['x1'] - W['x0'], 0.07, fw), ((W['x0'] + W['x1']) / 2, yG, W['z0'] + fw / 2)),
                   ('wf_T', (W['x1'] - W['x0'], 0.07, fw), ((W['x0'] + W['x1']) / 2, yG, W['z1'] - fw / 2))]:
    box(nm, sz, lc, m_alu, bevel=0.003)
cx = (W['x0'] + W['x1']) / 2
for k, (xa, xb, yy) in enumerate([(W['x0'] + fw, cx + 0.02, yG - 0.012), (cx - 0.02, W['x1'] - fw, yG + 0.012)]):
    g = box(f'glass{k}', (xb - xa, 0.004, W['z1'] - W['z0'] - 2 * fw), ((xa + xb) / 2, yy, (W['z0'] + W['z1']) / 2), m_glass, bevel=0)
    g.visible_shadow = True

# rain beads on the outer pane (static); the window shot adds running drops
bm = bmesh.new()
for i in range(500):
    r = R.uniform(0.0006, 0.0028) if R.random() < 0.85 else R.uniform(0.003, 0.0045)
    x = R.uniform(W['x0'] + fw, W['x1'] - fw); z = R.uniform(W['z0'] + fw, W['z1'] - fw)
    yy = (yG + 0.012 if x > cx else yG - 0.012) + 0.002
    s = (r, r * 0.45, r * R.uniform(1.0, 1.5))
    stamp(bm, 'create_uvsphere', lambda c: Vector((c.x * s[0], max(c.y, -0.2) * s[1], c.z * s[2])) + Vector((x, yy, z)),
          u_segments=12, v_segments=8, radius=1.0)
drops = mesh_obj('rain_beads', bm, m_water); smooth_by_angle(drops, 80)

# mini blinds
blinds = link(bpy.data.objects.new('blinds', None))
slat_w = W['x1'] - W['x0'] - 0.02
bm = bmesh.new()
nx, ny = 24, 4
vs = []
for j in range(ny + 1):
    row = []
    for i in range(nx + 1):
        x = -slat_w / 2 + slat_w * i / nx; yy = -0.0125 + 0.025 * j / ny
        z = 0.0018 * (1 - (yy / 0.0125) ** 2)
        row.append(bm.verts.new((x, yy, z)))
    vs.append(row)
for j in range(ny):
    for i in range(nx):
        bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
slat_me = bpy.data.meshes.new('slat'); bm.to_mesh(slat_me); bm.free()
slat_me.materials.append(m_blind)
for p in slat_me.polygons:
    p.use_smooth = True
TILT = math.radians(-8)
z = W['z1'] - 0.04; k = 0
yB = RD - 0.035
while z > W['z0'] + 0.03:
    o = link(bpy.data.objects.new(f'slat{k}', slat_me)); o.parent = blinds
    o.location = (cx, yB, z); o.rotation_euler = (TILT + (math.radians(R.uniform(-2, 2))), 0, math.radians(R.uniform(-0.3, 0.3)))
    if k in (17, 18):   # a bent pair, like someone pried a gap to look out
        o.rotation_euler.x = TILT + math.radians(-30 if k == 17 else 26)
        o.location.z += 0.012 if k == 17 else -0.010
        o.location.y -= 0.004
    z -= 0.021; k += 1
box('blind_head', (slat_w + 0.01, 0.03, 0.028), (cx, yB, W['z1'] - 0.012), m_blind, bevel=0.003).parent = blinds
box('blind_bottom', (slat_w, 0.026, 0.008), (cx, yB, z + 0.012), m_blind, bevel=0.002).parent = blinds
m_cord = mat('cord', (0.6, 0.58, 0.54), 0.8)
for xx in (cx - slat_w * 0.33, cx + slat_w * 0.33):
    for dy in (-0.0125, 0.0125):
        c = cyl('ladder', 0.0006, W['z1'] - z, (xx, yB + dy, (W['z1'] + z) / 2), m_cord, verts=6)
        c.parent = blinds
wand = cyl('wand', 0.0035, 0.55, (W['x0'] + 0.06, yB - 0.02, W['z1'] - 0.32), mat('wand', (0.6, 0.6, 0.58), 0.25, **{'Transmission Weight': 0.6}))
wand.parent = blinds

# outlets / switch / smoke detector
for nm, lc, rot in [('outlet_bed', (0.95, RD - 0.004, 0.80), (math.pi / 2, 0, 0)), ('outlet_desk', (RW - 0.004, 3.0, 0.30), (math.pi / 2, 0, math.pi / 2)),
                    ('switch', (DOOR['x1'] + 0.12, 0.004, 1.2), (math.pi / 2, 0, 0))]:
    box(nm, (0.07, 0.115, 0.006), lc, m_white_plastic, rot=rot, bevel=0.0015)
sd = cyl('smoke_detector', 0.065, 0.035, (RW / 2, RD / 2, RH - 0.0175), m_white_plastic, bevel=0.008)
led = cyl('smoke_led', 0.0012, 0.002, (RW / 2 + 0.03, RD / 2, RH - 0.036), emit_mat('smoke_led_m', (0.2, 1.0, 0.25), 8))

# ---------------------------------------------------------------- bed
mw, ml = BED['x1'] - BED['x0'], BED['y1'] - BED['y0']
mcx, mcy = (BED['x0'] + BED['x1']) / 2, (BED['y0'] + BED['y1']) / 2
box('mattress', (mw - 0.01, ml - 0.01, MZ1 - MZ0 - 0.01), (mcx, mcy, (MZ0 + MZ1) / 2 - 0.005), m_vinyl, bevel=0.035, segs=4)
sh = box('fitted_sheet', (mw + 0.006, ml + 0.006, 0.13), (mcx, mcy, MZ1 - 0.06), m_sheet, bevel=0.04, segs=4, apply=True)
# open the bottom of the sheet box and wrinkle it
bm = bmesh.new(); bm.from_mesh(sh.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context='FACES')
bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.03], cuts=12, use_grid_fill=True)
bm.to_mesh(sh.data); bm.free()
tx = bpy.data.textures.new('sheet_wrinkle', 'DISTORTED_NOISE'); tx.noise_scale = 0.09; tx.distortion = 2.0
d = sh.modifiers.new('wr', 'DISPLACE'); d.texture = tx; d.strength = 0.007; d.mid_level = 0.5; d.texture_coords = 'GLOBAL'
s2 = sh.modifiers.new('sub', 'SUBSURF'); s2.levels = 1; s2.render_levels = 2
smooth_by_angle(sh, 70)
# frame: laminate side rails, head/foot boards, legs
box('rail_side', (0.025, ml + 0.05, 0.16), (BED['x1'] + 0.0125, mcy, MZ0 - 0.06), m_oak, bevel=0.003)
box('rail_wall', (0.025, ml + 0.05, 0.16), (BED['x0'] - 0.0125 + 0.012, mcy, MZ0 - 0.06), m_oak, bevel=0.003)
box('headboard', (mw + 0.05, 0.025, 0.95), (mcx, BED['y1'] + 0.0125, 0.475), m_oak, bevel=0.003)
box('footboard', (mw + 0.05, 0.025, 0.72), (mcx, BED['y0'] - 0.0125, 0.36), m_oak, bevel=0.003)
# under-bed: storage tote and a shoebox in the dark
box('tote', (0.55, 0.40, 0.17), (mcx + 0.05, 3.0, 0.09), mat('tote', (0.25, 0.27, 0.3), 0.15, **{'Transmission Weight': 0.5}), bevel=0.01)

cloth_lib = os.path.join(WORK, 'cloth.blend')
with bpy.data.libraries.load(cloth_lib) as (src, dst):
    dst.objects = list(src.objects)
cmat = {'pillow': m_pillowcase, 'comforter': m_comf, 'hoodie': m_hoodie, 'apron': m_apron}
for o in dst.objects:
    link(o)
    o.data.materials.clear(); o.data.materials.append(cmat[o.name])
    o.location += {'hoodie': Vector((-0.17, -0.11, 0)), 'apron': Vector((-0.53, -0.07, 0))}.get(o.name, Vector())
    for p in o.data.polygons:
        p.use_smooth = True
    if o.name in ('comforter', 'apron'):
        so = o.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 0.03 if o.name == 'comforter' else 0.0025; so.offset = 1
    sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
    if o.name == 'pillow':
        pass
    if o.name == 'hoodie':
        # drawstring cords and a kangaroo-pocket seam are too small to sim; add the cords as curves later
        pass

# charger cable: brick in the wall outlet, cable across the mattress and over the edge, hanging empty
bpy.ops.object.select_all(action='DESELECT')
box('charger_brick', (0.026, 0.026, 0.026), (0.95, RD - 0.018, 0.80), m_white_plastic, bevel=0.003)
cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0017; cu.bevel_resolution = 3; cu.resolution_u = 24
sp = cu.splines.new('BEZIER')
pts = [(0.95, RD - 0.032, 0.787), (0.93, RD - 0.06, 0.70), (0.90, 4.18, MZ1 + 0.004), (0.96, 3.86, MZ1 + 0.003),
       (1.015, 3.66, MZ1 - 0.004), (1.045, 3.60, MZ1 - 0.08), (1.05, 3.585, 0.36)]
sp.bezier_points.add(len(pts) - 1)
for bp, p in zip(sp.bezier_points, pts):
    bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
cable = link(bpy.data.objects.new('cable', cu)); cu.materials.append(mat('cable_m', (0.75, 0.75, 0.73), 0.45))
plug = box('usbc_plug', (0.0085, 0.0062, 0.022), (1.05, 3.585, 0.36 - 0.011), m_white_plastic, bevel=0.0025)
tip = box('usbc_tip', (0.0084, 0.0026, 0.0065), (1.05, 3.585, 0.36 - 0.025), m_alu, bevel=0.0012)

# polaroids + washi tape above the bed, unlit string lights
m_tape = mat('washi', (0.75, 0.55, 0.5), 0.6, **{'Transmission Weight': 0.3})
for i, (y, z, rz) in enumerate([(3.15, 1.42, 4), (3.42, 1.47, -3), (3.70, 1.40, 6), (3.30, 1.20, -5)]):
    p = slab(f'polaroid{i}', 0.088, 0.107, 0.0005, 0.001, image_mat(f'pol{i}', I(f'polaroid{i}.png'), 0.45, ext='CLIP'))
    p.location = (0.004, y, z); p.rotation_euler = (math.radians(90), math.radians(rz), math.radians(90))
    t = box(f'tape{i}', (0.035, 0.012, 0.0004), (0.0052, y, z + 0.05), m_tape, bevel=0, rot=(math.radians(90), math.radians(rz + R.uniform(-8, 8)), math.radians(90)))
cu = bpy.data.curves.new('string_lights', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0012; cu.resolution_u = 32
sp = cu.splines.new('BEZIER'); sl = [(0.012, 2.45, 1.85), (0.012, 3.0, 1.68), (0.012, 3.55, 1.82), (0.012, 4.1, 1.66), (0.03, 4.36, 1.9)]
sp.bezier_points.add(len(sl) - 1)
for bp, p in zip(sp.bezier_points, sl):
    bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
sl_o = link(bpy.data.objects.new('string_lights', cu)); cu.materials.append(mat('wire', (0.05, 0.08, 0.04), 0.4))
m_bulb = mat('bulb_off', (0.8, 0.75, 0.6), 0.05, **{'Transmission Weight': 0.85})
for k in range(18):
    t = (k + 0.5) / 18
    seg = min(int(t * (len(sl) - 1)), len(sl) - 2); u = t * (len(sl) - 1) - seg
    a, b = Vector(sl[seg]), Vector(sl[seg + 1])
    p = a.lerp(b, u); p.z -= 0.035 * math.sin(math.pi * u) + 0.012
    bb = cyl(f'bulb{k}', 0.004, 0.012, p, m_bulb, verts=12, bevel=0.0015)

# ---------------------------------------------------------------- nightstand + clock
N = NIGHT
ncx, ncy = (N['x0'] + N['x1']) / 2, (N['y0'] + N['y1']) / 2
box('nightstand', (N['x1'] - N['x0'], N['y1'] - N['y0'], N['z'] - 0.02), (ncx, ncy, (N['z'] - 0.02) / 2), m_oak, bevel=0.003)
box('nightstand_top', (N['x1'] - N['x0'] + 0.01, N['y1'] - N['y0'] + 0.01, 0.02), (ncx, ncy, N['z'] - 0.01), m_oak, bevel=0.003)
for k, zz in enumerate((0.38, 0.17)):
    box(f'ns_drawer{k}', (0.004, N['y1'] - N['y0'] - 0.03, 0.17), (N['x0'] - 0.002, ncy, zz), m_oak, bevel=0.0015)
    box(f'ns_pull{k}', (0.012, 0.09, 0.01), (N['x0'] - 0.01, ncy, zz + 0.05), m_alu, bevel=0.003)

clock = link(bpy.data.objects.new('clock', None))
clock.location = (ncx + 0.02, ncy - 0.04, N['z']); clock.rotation_euler = (0, 0, math.radians(-28))
body = box('clock_body', (0.15, 0.07, 0.062), (0, 0, 0.031), mat('clock_plastic', (0.018, 0.018, 0.02), 0.28), bevel=0.008, segs=4); body.parent = clock
face = box('clock_face', (0.128, 0.002, 0.044), (0, -0.0348, 0.033), mat('clock_lens', (0.03, 0.0, 0.0), 0.04, **{'Coat Weight': 1.0}), bevel=0.0008); face.parent = clock
for fx in (-0.06, 0.06):
    ft = box('clock_foot', (0.02, 0.05, 0.003), (fx, 0, 0.0015), m_dark, bevel=0.001); ft.parent = clock
SEG = {'a': (0, 1, 1), 'b': (1, 0.5, 0), 'c': (1, -0.5, 0), 'd': (0, -1, 1), 'e': (-1, -0.5, 0), 'f': (-1, 0.5, 0), 'g': (0, 0, 1)}
DIG = {'3': 'abcdg', '4': 'bcfg', '7': 'abc', '8': 'abcdefg'}
def segs(bm, cxp, which, w=0.017, h=0.030, th=0.0032):
    for s_ in which:
        sx, sy, horiz = SEG[s_]
        px, py = cxp + sx * w / 2, sy * h / 2
        L_ = (w if horiz else h / 2) - th * 1.1
        sz = (L_, 0.0006, th) if horiz else (th, 0.0006, L_)
        def f_(c, sz=sz, px=px, py=py):
            q = Vector((c.x * sz[0] + px, c.y * sz[1], c.z * sz[2] + py)); q.x += 0.12 * q.z   # italic slant
            return q
        stamp(bm, 'create_cube', f_, size=1.0)
m_led = emit_mat('led_on', (1.0, 0.045, 0.012), 4.0)
m_ghost = mat('led_off', (0.06, 0.004, 0.002), 0.3)
bm_on, bm_off = bmesh.new(), bmesh.new()
xs = [-0.044, -0.020, 0.010, 0.034]
for xd, ch in zip(xs, ' 347'):
    on = DIG.get(ch, '')
    segs(bm_on, xd, on)
    segs(bm_off, xd, ''.join(c for c in 'abcdefg' if c not in on))
lit = mesh_obj('clock_digits', bm_on, m_led); lit.parent = clock; lit.location = (0, -0.0362, 0.033)
gh = mesh_obj('clock_ghost', bm_off, m_ghost); gh.parent = clock; gh.location = (0, -0.0360, 0.033)
m_colon = emit_mat('colon', (1.0, 0.045, 0.012), 4.0)
for k, zz in enumerate((0.006, -0.006)):
    c = box(f'clock_colon{k}', (0.0032, 0.0006, 0.0032), (-0.004 + 0.12 * zz, -0.0362, 0.033 + zz), m_colon, bevel=0); c.parent = clock
pm = box('clock_pm', (0.002, 0.0006, 0.002), (-0.058, -0.0362, 0.046), m_ghost, bevel=0); pm.parent = clock
cord = cyl('clock_cord', 0.0018, 0.6, (ncx + 0.08, N['y1'] - 0.02, 0.3), m_dark, verts=8)
# water bottle + hair tie + lip balm
wb = lathe('water_bottle', [(0, 0), (0.033, 0.0), (0.034, 0.01), (0.034, 0.19), (0.026, 0.215), (0.016, 0.23), (0.016, 0.245), (0, 0.245)],
           (ncx - 0.1, ncy + 0.12, N['z']), mat('bottle', (0.35, 0.42, 0.45), 0.1, **{'Transmission Weight': 0.9, 'IOR': 1.45}))
cyl('bottle_cap', 0.0175, 0.022, (ncx - 0.1, ncy + 0.12, N['z'] + 0.256), m_dark, bevel=0.002)
ring = bpy.data.meshes.new('hair_tie'); bm = bmesh.new()
bmesh.ops.create_circle(bm, segments=24, radius=0.016); bm.to_mesh(ring); bm.free()
ht = link(bpy.data.objects.new('hair_tie', ring)); ht.location = (ncx + 0.1, ncy + 0.1, N['z'] + 0.003)
ht.modifiers.new('sk', 'SKIN') if False else None
cu = bpy.data.curves.new('tie', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0022
sp = cu.splines.new('POLY'); sp.points.add(23); sp.use_cyclic_u = True
for i, p in enumerate(sp.points):
    a = 2 * math.pi * i / 24; rr = 0.016 + 0.002 * math.sin(3 * a)
    p.co = (rr * math.cos(a), rr * math.sin(a) * 0.8, 0.0006 * math.sin(5 * a), 1)
bpy.data.objects.remove(ht)
ht = link(bpy.data.objects.new('hair_tie', cu)); ht.location = (ncx + 0.1, ncy + 0.1, N['z'] + 0.0025); cu.materials.append(mat('tie_m', (0.02, 0.02, 0.02), 0.5))
cyl('lip_balm', 0.0075, 0.065, (ncx + 0.05, ncy + 0.15, N['z'] + 0.0075), mat('balm', (0.55, 0.12, 0.2), 0.35), rot=(math.pi / 2, 0, 0.6), bevel=0.002)

# ---------------------------------------------------------------- desk area
D = DESK
dcx, dcy = (D['x0'] + D['x1']) / 2, (D['y0'] + D['y1']) / 2
box('desk_top', (D['x1'] - D['x0'], D['y1'] - D['y0'], 0.03), (dcx, dcy, D['z'] - 0.015), m_oak, bevel=0.003)
box('desk_side', (D['x1'] - D['x0'] - 0.02, 0.02, D['z'] - 0.03), (dcx + 0.01, D['y1'] - 0.01, (D['z'] - 0.03) / 2), m_oak, bevel=0.002)
box('desk_ped', (D['x1'] - D['x0'] - 0.02, 0.42, D['z'] - 0.03), (dcx + 0.01, D['y0'] + 0.21, (D['z'] - 0.03) / 2), m_oak, bevel=0.002)
for k, zz in enumerate((0.62, 0.42, 0.17)):
    hgt = 0.17 if k == 0 else 0.22 if k == 1 else 0.24
    box(f'desk_drawer{k}', (0.006, 0.40, hgt - 0.008), (D['x0'] + 0.007, D['y0'] + 0.21, zz), m_oak, bevel=0.0015)
    box(f'desk_pull{k}', (0.012, 0.11, 0.01), (D['x0'] - 0.002, D['y0'] + 0.21, zz + hgt / 2 - 0.04), m_alu, bevel=0.003)
box('desk_back', (0.012, D['y1'] - D['y0'], 0.35), (D['x1'] - 0.01, dcy, D['z'] - 0.2), m_oak, bevel=0.002)
# shelf above desk with books
box('shelf', (0.25, D['y1'] - D['y0'], 0.022), (RW - 0.125, dcy, 1.42), m_oak, bevel=0.003)
for yy in (D['y0'] + 0.1, D['y1'] - 0.1):
    box('bracket', (0.2, 0.012, 0.12), (RW - 0.1, yy, 1.35), m_alu, bevel=0.002)
try:
    with bpy.data.libraries.load(M('decorative_book_set_01/decorative_book_set_01.blend')) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith('book_')]
    bk = [o for o in dst.objects if o is not None]
    for o in bk:
        link(o)
    bk.sort(key=lambda o: o.location.x)
    keep = bk[:16]
    for o in bk[16:]:
        bpy.data.objects.remove(o)
    x0 = keep[0].location.x
    shelf_set = link(bpy.data.objects.new('shelf_books', None))
    for o in keep:
        o.parent = shelf_set
        o.location.x -= x0
    shelf_set.location = (RW - 0.13, D['y0'] + 0.12, 1.431); shelf_set.rotation_euler = (0, 0, math.radians(90))
except Exception as e:
    print('books failed', e)

# laptop: base + hinged lid, screen is an emitter, an area light gives the screen's spill a clean sample
lap = link(bpy.data.objects.new('laptop', None))
lap.location = (3.13, 3.23, D['z']); lap.rotation_euler = (0, 0, math.radians(-90 + 9))
base = slab('lap_base', 0.312, 0.221, 0.0145, 0.011, m_laptop, bevel=0.0018); base.parent = lap
kb = box('lap_kbwell', (0.27, 0.105, 0.0006), (0, 0.035, 0.0145), mat('kbwell', (0.02, 0.02, 0.022), 0.6), bevel=0); kb.parent = lap
m_key = mat('keycap', (0.012, 0.012, 0.013), 0.48); rough_variation(m_key.node_tree, m_key.node_tree.nodes['Principled BSDF'], None, 60, 0.45)
bm = bmesh.new()
for r_ in range(6):
    for c_ in range(14):
        kx = -0.122 + c_ * 0.0188; ky = 0.075 - r_ * 0.0185
        stamp(bm, 'create_cube', lambda c: Vector((c.x * 0.0158 + kx, c.y * 0.0158 + ky, c.z * 0.0012 + 0.0151)), size=1.0)
keys = mesh_obj('lap_keys', bm, m_key); keys.parent = lap
bv = keys.modifiers.new('b', 'BEVEL'); bv.width = 0.0012; bv.segments = 2
tp = slab('lap_trackpad', 0.12, 0.075, 0.0003, 0.004, mat('trackpad', (0.22, 0.22, 0.24), 0.22, 0.6), bevel=0); tp.parent = lap; tp.location = (0, -0.06, 0.0145)
lid = link(bpy.data.objects.new('lap_lid', None)); lid.parent = lap; lid.location = (0, 0.1105, 0.0145)
lid.rotation_euler = (math.radians(-112), 0, 0)
lidm = slab('lap_lidshell', 0.312, 0.214, 0.006, 0.011, m_laptop, bevel=0.0015); lidm.parent = lid; lidm.location = (0, -0.107, 0)
bez = slab('lap_bezel', 0.306, 0.208, 0.0004, 0.009, m_black_gloss, bevel=0); bez.parent = lid; bez.location = (0, -0.107, -0.0004)
m_scr = bpy.data.materials.new('lap_screen'); m_scr.use_nodes = True
nt = m_scr.node_tree; P = nt.nodes['Principled BSDF']
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img(I('laptop_page.png')); ti.extension = 'CLIP'
nt.links.new(ti.outputs['Color'], P.inputs['Emission Color']); P.inputs['Emission Strength'].default_value = 1.5
P.inputs['Base Color'].default_value = (0.0, 0.0, 0.0, 1); P.inputs['Roughness'].default_value = 0.05
scr = slab('lap_display', 0.288, 0.180, 0.0002, 0.002, m_scr, bevel=0); scr.parent = lid; scr.location = (0, -0.112, -0.0008)
scr.rotation_euler = (math.pi, 0, 0)  # face the screen down (toward the user when the lid is open)
bpy.ops.object.light_add(type='AREA', location=(0, 0, 0)); la = bpy.context.object; la.name = 'L_laptop'
la.parent = lid; la.location = (0, -0.112, -0.004); la.rotation_euler = (0, 0, 0)
la.data.shape = 'RECTANGLE'; la.data.size = 0.28; la.data.size_y = 0.17; la.data.energy = 3.5; la.data.color = (0.82, 0.88, 1.0)
la.data.spread = math.radians(150)
la.visible_camera = False; la.visible_glossy = False
cyl('lap_charger_cable', 0.0015, 0.3, (3.2, 3.37, D['z'] + 0.002), m_white_plastic, verts=8, rot=(math.pi / 2, 0, 0.3))

# desk clutter: noodle cup, cans, crumpled paper, sticky notes, sealed textbook, pens
z0 = D['z']
cup = lathe('noodle_cup', [(0, 0.002), (0.036, 0.0), (0.0372, 0.004), (0.048, 0.098), (0.0505, 0.100), (0.0505, 0.1035), (0.0475, 0.1035), (0.0462, 0.1), (0.035, 0.006), (0, 0.006)],
            (2.93, 3.47, z0), image_mat('cup_print', I('cup.png'), 0.55))
broth = cyl('broth', 0.0445, 0.002, (2.93, 3.47, z0 + 0.078), mat('broth', (0.25, 0.12, 0.04), 0.05, **{'Transmission Weight': 0.0, 'Coat Weight': 1.0}), verts=48)
bm = bmesh.new()
for i in range(40):  # cold noodles: little tangled tubes on the broth surface
    a = R.uniform(0, 6.28); rr = R.uniform(0, 0.036)
    ret = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0018, radius2=0.0018, depth=R.uniform(0.02, 0.05))
    M_ = Matrix.Translation((rr * math.cos(a), rr * math.sin(a), 0.0)) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Rotation(math.pi / 2 + R.uniform(-0.2, 0.2), 4, 'X')
    bmesh.ops.transform(bm, matrix=M_, verts=ret['verts'])
nd = mesh_obj('noodles', bm, mat('noodle', (0.72, 0.55, 0.28), 0.35, **{'Subsurface Weight': 0.3})); nd.location = (2.93, 3.47, z0 + 0.0795)
smooth_by_angle(nd, 80)
# peeled lid: a disc, half of it bent up and back
bm = bmesh.new()
NS, NR, RL = 72, 12, 0.0508
centre = bm.verts.new((0, 0, 0)); rings = []
for i in range(1, NR + 1):
    rings.append([bm.verts.new((RL * i / NR * math.cos(2 * math.pi * j / NS), RL * i / NR * math.sin(2 * math.pi * j / NS), 0)) for j in range(NS)])
for j in range(NS):
    bm.faces.new((centre, rings[0][j], rings[0][(j + 1) % NS]))
for a_, b_ in zip(rings, rings[1:]):
    for j in range(NS):
        bm.faces.new((a_[j], b_[j], b_[(j + 1) % NS], a_[(j + 1) % NS]))
HX = 0.004
for v in bm.verts:   # peeled flap: past the hinge line the foil lifts and curls back
    if v.co.x > HX:
        d_ = v.co.x - HX; rb = 0.012
        ang = min(d_ / rb, math.radians(118))
        arc = ang * rb; rest = d_ - arc
        x1 = HX + rb * math.sin(ang); z1 = rb * (1 - math.cos(ang))
        v.co.x = x1 + rest * math.cos(ang); v.co.z = z1 + rest * math.sin(ang) + 0.0008 * noise.noise(v.co * 120)
uv = bm.loops.layers.uv.new('UVMap')
lid_c = mesh_obj('cup_lid', bm, mat('cup_lid_m', (0.72, 0.70, 0.66), 0.3, 0.6)); lid_c.location = (2.93, 3.47, z0 + 0.1037)
so = lid_c.modifiers.new('s', 'SOLIDIFY'); so.thickness = 0.0004
fork = box('fork', (0.004, 0.11, 0.0018), (2.925, 3.48, z0 + 0.09), mat('fork_m', (0.75, 0.74, 0.7), 0.25, **{'Transmission Weight': 0.3}), bevel=0.0006, rot=(math.radians(55), 0, math.radians(20)))

can_prof = [(0, 0.008), (0.020, 0.0), (0.029, 0.004), (0.0331, 0.016), (0.0331, 0.150), (0.0290, 0.161), (0.0272, 0.1655), (0.0286, 0.1685), (0.027, 0.1688), (0.026, 0.165), (0, 0.1655)]
cans = []
for k, (pos, rot, pr) in enumerate([((2.83, 2.74, z0), (0, 0, 0.4), 'can_a.png'), ((3.00, 3.68, z0), (0, 0, 2.0), 'can_a.png'),
                                    ((3.00, 3.00, z0 + 0.0331), (math.pi / 2, 0, 2.3), 'can_b.png')]):
    m_can = image_mat(f'can_print{k}', I(pr), 0.28, metal=0.85, coat=0.4)
    c = lathe(f'can{k}', can_prof, pos, m_can, segs=64); c.rotation_euler = rot
    tab = box(f'can_tab{k}', (0.012, 0.02, 0.0008), (0, 0.006, 0.1662), m_alu, bevel=0.0003); tab.parent = c
    lidc = cyl(f'can_top{k}', 0.0262, 0.0005, (0, 0, 0.1655), m_alu, verts=48); lidc.parent = c
    cans.append(c)
for k, (x, y, r_) in enumerate([(2.86, 3.12, 0.034), (2.86, 3.62, 0.03), (3.25, 2.70, 0.036), (2.68, 2.85, 0.032), (2.60, 3.35, 0.03)]):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=r_)
    sd_ = R.uniform(0, 100)
    for v in bm.verts:
        n_ = v.co.normalized()
        v.co += n_ * r_ * (0.35 * noise.noise(v.co * 55 + Vector((sd_, 0, 0))) + 0.12 * noise.noise(v.co * 160 + Vector((0, sd_, 0))))
        v.co.z *= 0.8
    zz = z0 + r_ * 0.7 if x > D['x0'] else r_ * 0.7
    o = mesh_obj(f'crumple{k}', bm, m_paper); o.location = (x, y, zz); o.rotation_euler = (R.uniform(0, 3), R.uniform(0, 3), R.uniform(0, 3))
# sticky notes: on the desk, on the lid back, on the wall above the desk
def sticky(name, png, loc, rot, curl=0.012):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=8, y_segments=8, size=1.0)
    mx_ = max(abs(v.co.x) for v in bm.verts)
    for v in bm.verts:
        v.co *= 0.038 / mx_
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = (l.vert.co.x / 0.076 + 0.5, l.vert.co.y / 0.076 + 0.5)
    for v in bm.verts:
        t_ = max(0.0, (-v.co.y - 0.005) / 0.033)
        v.co.z += curl * t_ * t_
    o = mesh_obj(name, bm, image_mat(name + '_m', I(png), 0.65, ext='CLIP')); o.location = loc; o.rotation_euler = rot
    s_ = o.modifiers.new('s', 'SOLIDIFY'); s_.thickness = 0.0002
    return o
sticky('sticky0', 'note_y.png', (2.92, 3.38, z0 + 0.0002), (0, 0, 0.3), 0.004)
sticky('sticky1', 'note_p.png', (2.85, 3.62, z0 + 0.0003), (0, 0, -0.5), 0.006)
for k, (y, z, png) in enumerate([(2.95, 1.05, 'note_y.png'), (3.06, 1.08, 'note_b.png'), (3.18, 1.03, 'note_y.png'), (3.4, 1.07, 'note_p.png'), (3.52, 1.0, 'note_y.png'), (2.88, 0.96, 'note_p.png')]):
    sticky(f'wall_sticky{k}', png, (RW - 0.002, y, z), (math.radians(90), math.radians(R.uniform(-6, 6)), math.radians(-90)), 0.01)
# sealed textbook (shrink-wrap)
tb = link(bpy.data.objects.new('textbook', None)); tb.location = (3.22, 3.67, z0); tb.rotation_euler = (0, 0, math.radians(97))
pages = box('tb_pages', (0.205, 0.268, 0.040), (0.002, 0, 0.023), mat('pages', (0.75, 0.73, 0.68), 0.8), bevel=0.001); pages.parent = tb
m_cov = bpy.data.materials.new('tb_cover'); m_cov.use_nodes = True
nt = m_cov.node_tree; P = nt.nodes['Principled BSDF']
tc_ = nt.nodes.new('ShaderNodeTexCoord'); ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img(I('cover.png')); ti.extension = 'EXTEND'
nt.links.new(tc_.outputs['Generated'], ti.inputs['Vector']); nt.links.new(ti.outputs['Color'], P.inputs['Base Color'])
P.inputs['Roughness'].default_value = 0.45; P.inputs['Coat Weight'].default_value = 1.0; P.inputs['Coat Roughness'].default_value = 0.04
for k, zz in enumerate((0.0015, 0.0445)):
    b_ = box(f'tb_board{k}', (0.212, 0.276, 0.003), (0, 0, zz), m_cov, bevel=0.001); b_.parent = tb
sp_ = box('tb_spine', (0.004, 0.276, 0.046), (-0.106, 0, 0.023), m_cov, bevel=0.0015); sp_.parent = tb
# pens and the notepads from Poly Haven
try:
    root, objs = import_gltf(M('stationery_supplies/stationery_supplies.gltf'), (0, 0, 0))
    keepn = {'stationery_supplies_pen_blue': ((2.90, 3.10, z0 + 0.005), (0, 0, 0.9)), 'stationery_supplies_pencil_used': ((2.88, 3.82, z0 + 0.004), (0, 0, -0.3)),
             'stationery_supplies_pen_red': ((3.25, 3.40, z0 + 0.004), (0, 0, 2.1))}
    for o in objs:
        if o.type == 'MESH' and o.name in keepn:
            o.parent = None; o.location, o.rotation_euler = keepn[o.name]
        elif o.type == 'MESH':
            bpy.data.objects.remove(o)
    root, objs = import_gltf(M('office_notepads/office_notepads.gltf'), (0, 0, 0))
    keepn = {'office_notepads_yellow_pad': ((2.95, 3.24, z0 + 0.001), (0, 0, 1.4)), 'office_notepads_sticky_stack': ((3.25, 2.80, z0 + 0.001), (0, 0, 0.5))}
    for o in objs:
        if o.type == 'MESH' and o.name in keepn:
            o.parent = None; o.location, o.rotation_euler = keepn[o.name]
        elif o.type == 'MESH':
            bpy.data.objects.remove(o)
    root, objs = import_gltf(M('SchoolChair_01/SchoolChair_01.gltf'), (2.38, 3.30, 0), rot=(0, 0, math.radians(-75)), name='chair')
    root, objs = import_gltf(M('plastic_crate_01/plastic_crate_01.gltf'), (1.85, 4.17, 0), rot=(0, 0, math.radians(92)), name='crate')
    root, objs = import_gltf(M('cardboard_box_01/cardboard_box_01.gltf'), (2.95, 0.45, 0), rot=(0, 0, math.radians(15)), name='box')
    root, objs = import_gltf(M('binder_notebook/binder_notebook.gltf'), (0, 0, 0), name='binder')
    for o in objs:
        if o.type == 'MESH' and o.name == 'binder_notebook':
            o.parent = None; o.location = (2.08, 1.62, 0.004); o.rotation_euler = (0, 0, math.radians(-50))
        elif o.type == 'MESH':
            o.parent = None; o.location = (2.30, 1.95, 0.19); o.rotation_euler = (math.radians(70), 0, math.radians(10))
except Exception as e:
    print('gltf import failed', e)

# trash bin under the desk, overflowing
bin_ = lathe('trash_bin', [(0, 0.0), (0.12, 0.0), (0.135, 0.30), (0.131, 0.30), (0.116, 0.006), (0, 0.006)], (3.15, 3.62, 0.0), m_dark)
for k in range(3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.035)
    for v in bm.verts:
        v.co += v.co.normalized() * 0.035 * 0.35 * noise.noise(v.co * 50 + Vector((k * 7, 0, 0)))
    o = mesh_obj(f'bin_crumple{k}', bm, m_paper); o.location = (3.15 + R.uniform(-0.05, 0.05), 3.62 + R.uniform(-0.05, 0.05), 0.29 + k * 0.02)

# ---------------------------------------------------------------- wardrobe
box('wardrobe', (0.6, 0.8, 1.95), (0.3, 1.15, 0.975), m_oak, bevel=0.003)
for k, yy in enumerate((0.95, 1.35)):
    box(f'wd_door{k}', (0.008, 0.395, 1.88), (0.604, yy, 0.98), m_oak, bevel=0.0015)
    box(f'wd_pull{k}', (0.014, 0.012, 0.22), (0.615, yy + (0.17 if k == 0 else -0.17), 1.1), m_alu, bevel=0.003)

# ---------------------------------------------------------------- sink, faucet, mirror
S = SINK
scy = (S['y0'] + S['y1']) / 2
outer = box('basin', (0.40, S['y1'] - S['y0'], 0.17), (RW - 0.20, scy, S['rim'] - 0.085), m_porc, bevel=0.025, segs=5)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1, location=(RW - 0.225, scy, S['rim'] + 0.01)); cav = bpy.context.object
cav.scale = (0.145, 0.205, 0.13)
bo = outer.modifiers.new('cut', 'BOOLEAN'); bo.object = cav; bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'
apply_mods(outer); bpy.data.objects.remove(cav)
bv = outer.modifiers.new('b', 'BEVEL'); bv.width = 0.004; bv.segments = 3; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(50)
apply_mods(outer); smooth_by_angle(outer, 40)
cyl('drain', 0.018, 0.004, (RW - 0.225, scy, S['rim'] - 0.118), m_chrome, bevel=0.0015)
cyl('drain_hole', 0.012, 0.004, (RW - 0.225, scy, S['rim'] - 0.1165), m_black_gloss)
fx, fy = RW - 0.05, scy
cyl('faucet_base', 0.026, 0.012, (fx, fy, S['rim'] + 0.006), m_chrome, bevel=0.003)
cyl('faucet_body', 0.0145, 0.10, (fx, fy, S['rim'] + 0.06), m_chrome, bevel=0.002)
cu = bpy.data.curves.new('spout', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0105; cu.bevel_resolution = 6; cu.resolution_u = 24
cu.use_fill_caps = True
sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
for bp, p in zip(sp.bezier_points, [(fx, fy, S['rim'] + 0.10), (fx - 0.06, fy, S['rim'] + 0.135), (fx - 0.115, fy, S['rim'] + 0.105)]):
    bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
spout = link(bpy.data.objects.new('spout', cu)); cu.materials.append(m_chrome)
TIP = Vector((fx - 0.118, fy, S['rim'] + 0.094))
aer = cyl('aerator', 0.0118, 0.014, TIP + Vector((0, 0, 0.004)), m_chrome, bevel=0.0012, rot=(0, math.radians(-12), 0))
screen_ = cyl('aerator_mesh', 0.0085, 0.001, TIP + Vector((-0.0006, 0, -0.0032)), mat('aer_mesh', (0.25, 0.25, 0.25), 0.4, 1.0), rot=(0, math.radians(-12), 0))
for k, dy in enumerate((-0.075, 0.075)):
    cyl(f'handle_base{k}', 0.018, 0.03, (fx, fy + dy, S['rim'] + 0.015), m_chrome, bevel=0.003)
    box(f'handle_lever{k}', (0.07, 0.012, 0.01), (fx - 0.03, fy + dy, S['rim'] + 0.034), m_chrome, bevel=0.004, rot=(0, math.radians(-8), 0))
# water spots on the porcelain + a little standing water at the drain
bm = bmesh.new()
for i in range(70):
    a = R.uniform(0, 6.28); rr = R.uniform(0.02, 0.13)
    px, py = RW - 0.225 + rr * 0.7 * math.cos(a), scy + rr * math.sin(a)
    # project onto the bowl: z on the ellipsoid
    u = ((px - (RW - 0.225)) / 0.145) ** 2 + ((py - scy) / 0.205) ** 2
    if u >= 0.95:
        continue
    pz = S['rim'] + 0.01 - 0.13 * math.sqrt(1 - u) + 0.0006
    r = R.uniform(0.0008, 0.003)
    stamp(bm, 'create_uvsphere', lambda c: Vector((c.x * r, c.y * r, max(c.z, 0) * r * 0.4)) + Vector((px, py, pz)),
          u_segments=10, v_segments=6, radius=1.0)
mesh_obj('basin_drops', bm, m_water, 80)
# mirror and toiletries
box('mirror', (0.006, 0.46, 0.62), (RW - 0.003, scy, 1.42), m_mirror, bevel=0.001)
box('mirror_frame', (0.004, 0.48, 0.64), (RW - 0.0005, scy, 1.42), m_alu, bevel=0.001)
lathe('tooth_cup', [(0, 0), (0.033, 0), (0.037, 0.10), (0.034, 0.10), (0.03, 0.004), (0, 0.004)], (RW - 0.06, S['y0'] + 0.03, S['rim']),
      mat('cup_plastic', (0.5, 0.6, 0.65), 0.15, **{'Transmission Weight': 0.6}))
box('toothbrush', (0.008, 0.012, 0.18), (RW - 0.055, S['y0'] + 0.035, S['rim'] + 0.1), mat('tb_m', (0.1, 0.4, 0.7), 0.3), bevel=0.003, rot=(0.25, 0.1, 0))
box('soap', (0.07, 0.05, 0.022), (RW - 0.06, S['y1'] - 0.04, S['rim'] + 0.011), mat('soap_m', (0.75, 0.66, 0.5), 0.3, **{'Subsurface Weight': 0.5}), bevel=0.008, segs=4)

# ---------------------------------------------------------------- floor: rug, phone, pile by the door
box('rug', (1.25, 1.55, 0.009), (1.72, 2.72, 0.0045), m_rug, bevel=0.003, rot=(0, 0, math.radians(-3)))
# phone (face up, screen on) on the rug beside the bed
phone = link(bpy.data.objects.new('phone', None)); phone.location = (1.30, 2.92, 0.009); phone.rotation_euler = (0, 0, math.radians(-17))
ph_body = slab('phone_body', 0.0715, 0.147, 0.0079, 0.0105, mat('phone_frame', (0.06, 0.06, 0.065), 0.3, 1.0), bevel=0.0018); ph_body.parent = phone
m_ph = bpy.data.materials.new('phone_screen'); m_ph.use_nodes = True
nt = m_ph.node_tree; P = nt.nodes['Principled BSDF']
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img(I('wallpaper.png')); ti.extension = 'CLIP'
nt.links.new(ti.outputs['Color'], P.inputs['Emission Color']); P.inputs['Emission Strength'].default_value = 0.7
P.inputs['Base Color'].default_value = (0, 0, 0, 1); P.inputs['Roughness'].default_value = 0.03
P.inputs['Coat Weight'].default_value = 1.0; P.inputs['Coat Roughness'].default_value = 0.02
rough_variation(nt, P, None, 120, 0.9)
ph_scr = slab('phone_screen', 0.0675, 0.1428, 0.0002, 0.0092, m_ph, bevel=0); ph_scr.parent = phone; ph_scr.location = (0, 0, 0.0079)
ph_isl = slab('phone_island', 0.020, 0.0058, 0.0001, 0.0029, m_black_gloss, bevel=0); ph_isl.parent = phone; ph_isl.location = (0, 0.0625, 0.0082)
bpy.ops.object.light_add(type='AREA', location=(0, 0, 0)); pl = bpy.context.object; pl.name = 'L_phone'
pl.parent = phone; pl.location = (0, 0, 0.012); pl.rotation_euler = (math.pi, 0, 0)
pl.data.shape = 'RECTANGLE'; pl.data.size = 0.066; pl.data.size_y = 0.14; pl.data.energy = 0.0; pl.data.color = (0.55, 0.5, 1.0)
pl.visible_camera = False

# slides by the bed foot (one flipped)
def slide(name, loc, rz, flip=False):
    root = link(bpy.data.objects.new(name, None)); root.location = loc; root.rotation_euler = (math.pi if flip else 0, 0, rz)
    sole = slab(name + '_sole', 0.10, 0.27, 0.028, 0.045, mat(name + '_m', (0.02, 0.02, 0.022), 0.6), bevel=0.006); sole.parent = root
    sole.location = (0, 0, -0.014 if not flip else -0.014)
    bm = bmesh.new()
    for i in range(13):
        a = math.pi * i / 12
        for j, yy in enumerate((-0.04, 0.04)):
            bm.verts.new((0.058 * math.cos(a), yy, 0.012 + 0.045 * math.sin(a)))
    bm.verts.ensure_lookup_table()
    for i in range(12):
        bm.faces.new((bm.verts[2 * i], bm.verts[2 * i + 2], bm.verts[2 * i + 3], bm.verts[2 * i + 1]))
    st = mesh_obj(name + '_strap', bm, mat(name + '_sm', (0.02, 0.02, 0.025), 0.5)); st.parent = root; st.location = (0, 0.05, 0)
    so_ = st.modifiers.new('s', 'SOLIDIFY'); so_.thickness = 0.006
    bv_ = st.modifiers.new('b', 'BEVEL'); bv_.width = 0.002; bv_.segments = 2
    smooth_by_angle(st, 60)
    return root
slide('slide_L', (0.92, 1.95, 0.014), 0.4)
slide('slide_R', (0.80, 1.72, 0.014), 2.2)

# backpack slumped by the chair, unzipped, stuff spilling
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(0.30, 0.17, 0.40), verts=bm.verts)
bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=7, use_grid_fill=True)
for v in bm.verts:
    x, y, zz = v.co
    zn = zz / 0.2
    v.co.y -= 0.035 * (1 - (x / 0.15) ** 2) * (1 - zn ** 2) * (1 if y < 0 else -0.3)      # front bulge
    if zz > 0.15:
        v.co.z -= 0.05 * (1 - (x / 0.15) ** 2)                                          # top sag
    v.co.x *= 1 + 0.08 * (zn - 1) * -0.5
    v.co += Vector((noise.noise(v.co * 18), noise.noise(v.co * 18 + Vector((4, 0, 0))), noise.noise(v.co * 18 + Vector((0, 4, 0))))) * 0.006
top = [f for f in bm.faces if f.normal.z > 0.6 and abs(f.calc_center_median().x) < 0.11 and abs(f.calc_center_median().y) < 0.05]
bmesh.ops.delete(bm, geom=top, context='FACES')
bag = mesh_obj('backpack', bm, m_bag)
so = bag.modifiers.new('s', 'SOLIDIFY'); so.thickness = 0.005
ss = bag.modifiers.new('sub', 'SUBSURF'); ss.levels = 2; ss.render_levels = 2
for p in bag.data.polygons:
    p.use_smooth = True
bag.location = (2.42, 2.12, 0.19); bag.rotation_euler = (math.radians(-14), math.radians(6), math.radians(-25))
for side in (-1, 1):
    cu = bpy.data.curves.new('strap', 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = 0.003; cu.extrude = 0.022; cu.bevel_resolution = 2; cu.resolution_u = 16
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(3)
    pts = [(side * 0.07, 0.09, 0.17), (side * 0.10, 0.14, 0.05), (side * 0.13, 0.22, -0.17), (side * 0.11, 0.10, -0.17)]
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    st = link(bpy.data.objects.new('bag_strap', cu)); st.parent = bag; cu.materials.append(m_strap)
bpy.ops.object.select_all(action='DESELECT')
# stuff spilling from the bag: notebook, charger brick + coiled cable, earbuds case, receipt
box('nb_spill', (0.19, 0.25, 0.008), (2.22, 1.92, 0.004), mat('nb_cover', (0.55, 0.12, 0.1), 0.5), bevel=0.002, rot=(0, 0, math.radians(30)))
box('nb_spill2', (0.17, 0.23, 0.006), (2.18, 1.98, 0.011), mat('nb_cover2', (0.12, 0.2, 0.35), 0.5), bevel=0.002, rot=(0, 0, math.radians(-15)))
box('brick', (0.045, 0.045, 0.028), (2.33, 1.80, 0.014), m_white_plastic, bevel=0.006, rot=(0, 0, 0.5))
slab('earbuds_case', 0.06, 0.048, 0.022, 0.018, m_white_plastic, bevel=0.006).location = (2.03, 1.74, 0.0)
cu = bpy.data.curves.new('coil', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0016; cu.resolution_u = 12
sp = cu.splines.new('POLY'); n_ = 70; sp.points.add(n_ - 1)
for i, p in enumerate(sp.points):
    a = i / n_ * 6.28 * 2.2; rr = 0.06 + 0.01 * math.sin(i * 0.7)
    p.co = (2.40 + rr * math.cos(a) + i * 0.0012, 1.72 + rr * math.sin(a) * 0.8, 0.0016 + 0.002 * (i % 7 == 0), 1)
link(bpy.data.objects.new('coil_cable', cu)); cu.materials.append(mat('coil_m', (0.75, 0.75, 0.73), 0.45))
rc = box('receipt', (0.075, 0.16, 0.0002), (1.95, 1.55, 0.0012), m_paper, bevel=0, rot=(0, 0, 0.9))
# name tag on the apron
tag = slab('nametag', 0.076, 0.026, 0.0018, 0.003, image_mat('tag_m', I('nametag.png'), 0.25, coat=0.6, ext='CLIP'), bevel=0.0005)
tag.location = (1.30, 1.10, 0.0068); tag.rotation_euler = (0.04, -0.03, math.radians(-38))

# ---------------------------------------------------------------- lights
bpy.ops.object.light_add(type='SPOT', location=STREET); st = bpy.context.object; st.name = 'L_street'
aim(st, (1.70, 4.45, 1.55))
st.data.energy = 9000; st.data.color = (0.72, 0.84, 1.0); st.data.spot_size = math.radians(16); st.data.spot_blend = 0.6
st.data.shadow_soft_size = 0.03
lamp_head = cyl('street_lamp_head', 0.18, 0.08, STREET + Vector((0, 0, 0.06)), emit_mat('lamp_glow', (0.75, 0.86, 1.0), 400), verts=24)
lamp_head.visible_shadow = False
# sky glow outside the window
bpy.ops.object.light_add(type='AREA', location=(cx, RD + 1.4, 1.7)); sk = bpy.context.object; sk.name = 'L_sky'
aim(sk, (cx, RD - 1.0, 0.8)); sk.data.size = 1.6; sk.data.energy = 7; sk.data.color = (0.38, 0.48, 0.78); sk.visible_camera = False
# far city lights for bokeh through the window
m_win_w = emit_mat('far_warm', (1.0, 0.62, 0.3), 2.5); m_win_c = emit_mat('far_cold', (0.6, 0.75, 1.0), 2.5)
for i in range(40):
    x = R.uniform(-30, 40); y = R.uniform(55, 75); z = R.uniform(-4, 14)
    o = box(f'far_window{i}', (R.uniform(0.5, 1.1), 0.1, R.uniform(0.6, 1.0)), (x, y, z), m_win_w if R.random() < 0.65 else m_win_c, bevel=0)
    o.visible_shadow = False
box('far_building', (160, 1, 50), (2, 78, 5), mat('bld', (0.02, 0.02, 0.025), 0.9), bevel=0)

# world: night HDRI, dim; only seen through the window
w = bpy.data.worlds.new('night'); sc.world = w; w.use_nodes = True
nt = w.node_tree; bg = nt.nodes['Background']
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(ASSETS, 'hdri', 'modern_buildings_night.hdr'))
tc_ = nt.nodes.new('ShaderNodeTexCoord'); mpn = nt.nodes.new('ShaderNodeMapping'); mpn.inputs['Rotation'].default_value = (0, 0, math.radians(110))
nt.links.new(tc_.outputs['Generated'], mpn.inputs['Vector']); nt.links.new(mpn.outputs['Vector'], env.inputs['Vector'])
nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.22

# haze: a room-sized volume, thin
haze = box('haze', (RW - 0.02, RD - 0.02, RH - 0.02), (RW / 2, RD / 2, RH / 2), None, bevel=0)
mh = bpy.data.materials.new('haze_m'); mh.use_nodes = True
nt = mh.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
pv = nt.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = 0.010; pv.inputs['Anisotropy'].default_value = 0.55
pv.inputs['Color'].default_value = (0.9, 0.92, 0.95, 1)
nt.links.new(pv.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
haze.data.materials.append(mh)
haze.visible_shadow = True

# camera placeholder
cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam
cam.location = (2.1, 0.45, 1.45); aim(cam, (1.4, 4.0, 1.0)); cd.lens = 35

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'room.blend'))
print('saved room', len(bpy.data.objects), 'objects')
