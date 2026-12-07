# Sets up one shot in room.blend (camera, lens, focus, move, per-shot lighting and animation) and renders it.
# Usage: blender --background --python shot.py -- <shot> <still|anim> [samples] [frame]
#   still -> <ROOM_WORK>/stills/<shot>.png   anim -> <ROOM_WORK>/frames/<shot>/####.png
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

argv = sys.argv[sys.argv.index('--') + 1:]
SHOT, MODE = argv[0], argv[1]
SAMPLES = int(argv[2]) if len(argv) > 2 else 256
FRAME = int(argv[3]) if len(argv) > 3 else None

_rx = os.path.join(WORK, 'room_x.blend')   # extras.py output (floor pile, sneakers, cable LED), if built
bpy.ops.wm.open_mainfile(filepath=_rx if os.path.exists(_rx) else os.path.join(WORK, 'room.blend'))
sc = bpy.context.scene
cam = sc.camera
O = bpy.data.objects
FPS = 24
STEP = {'wide': 2, 'desk': 2, 'clock': 2, 'floor': 2, 'bed': 2}
sc.render.fps = FPS


def render_setup(samples):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    sc.render.engine = 'CYCLES'; c = sc.cycles
    c.device = 'GPU'; c.samples = samples
    c.use_adaptive_sampling = True; c.adaptive_threshold = 0.012; c.adaptive_min_samples = 32
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True
    c.denoising_prefilter = 'ACCURATE'; c.denoising_quality = 'HIGH'
    c.max_bounces = 8; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 8
    c.volume_bounces = 1; c.transparent_max_bounces = 24
    c.sample_clamp_direct = 0; c.sample_clamp_indirect = 3.0
    c.blur_glossy = 0.6; c.caustics_reflective = False; c.caustics_refractive = False
    c.volume_step_rate = 2.0; c.volume_max_steps = 128
    c.use_light_tree = True
    c.film_exposure = 1.0
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 0.5
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = 1024, 768; sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = 0.0; sc.view_settings.gamma = 1.0
    sc.render.image_settings.media_type = 'IMAGE'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'
    sc.render.image_settings.compression = 15


def lens(mm, fstop, focus=None, focus_obj=None, sensor=36.0):
    cd = cam.data; cd.lens = mm; cd.sensor_width = sensor; cd.sensor_fit = 'HORIZONTAL'
    cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.aperture_blades = 0
    cd.dof.aperture_ratio = 1.0
    cd.clip_start = 0.005
    if focus_obj is not None:
        cd.dof.focus_object = focus_obj
    elif focus is not None:
        cd.dof.focus_distance = focus


def move(keys):
    """keys: list of (frame, location, target). Bezier-eased camera move with a look-at empty."""
    tgt = bpy.data.objects.new('cam_target', None); link(tgt)
    for o in (cam, tgt):
        o.animation_data_clear()
    cam.constraints.clear()
    tc = cam.constraints.new('TRACK_TO'); tc.target = tgt; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    for f, loc, t in keys:
        cam.location = loc; tgt.location = t
        cam.keyframe_insert('location', frame=f); tgt.keyframe_insert('location', frame=f)
    for o in (cam, tgt):
        if o.animation_data and o.animation_data.action:
            for fc in fcurves(o):
                for kp in fc.keyframe_points:
                    kp.interpolation = 'BEZIER'; kp.easing = 'AUTO'
                    kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
    return tgt


def fcurves(o):
    return fcurves_action(o.animation_data.action)


def fcurves_action(a):
    try:
        return list(a.fcurves)
    except AttributeError:   # layered actions (Blender 4.4+)
        out = []
        for layer in a.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    out += list(cb.fcurves)
        return out


def handheld(amount=0.0012, rot=0.08, speed=0.35):
    """Very subtle camera float, like a slider on a soft rig. Adds noise to the move via a child offset."""
    if not cam.animation_data or not cam.animation_data.action:
        cam.keyframe_insert('location', frame=sc.frame_start)
    for fc in fcurves(cam):
        if fc.data_path == 'location':
            m = fc.modifiers.new('NOISE'); m.scale = 1 / speed * FPS; m.strength = amount * 2; m.phase = 13.7 * (fc.array_index + 1)


def dust(center, size, n=350, seed=1, drift=(0.004, -0.002, -0.006), r=(0.00018, 0.0006)):
    rr = random.Random(seed)
    m = mat('dust_m', (0.85, 0.85, 0.82), 0.7, **{'Sheen Weight': 0.5})
    bm = bmesh.new()
    for i in range(n):
        p = Vector(center) + Vector((rr.uniform(-1, 1) * size[0], rr.uniform(-1, 1) * size[1], rr.uniform(-1, 1) * size[2]))
        s = rr.uniform(*r)
        stamp(bm, 'create_icosphere', lambda c: c * s + p, subdivisions=1, radius=1.0)
    o = mesh_obj('dust', bm, m)
    # slow drift + a little turbulence on the whole cloud is cheap and reads as air moving
    o.location = (0, 0, 0); o.keyframe_insert('location', frame=sc.frame_start)
    L = sc.frame_end - sc.frame_start
    o.location = Vector(drift) * L / FPS * 6; o.keyframe_insert('location', frame=sc.frame_end)
    for fc in fcurves(o):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
        md = fc.modifiers.new('NOISE'); md.scale = 60; md.strength = 0.004; md.phase = fc.array_index * 7
    o.visible_shadow = False
    return o


def hide(*names):
    for n in names:
        if n in O:
            O[n].hide_render = True


def frames(a, b):
    sc.frame_start, sc.frame_end = a, b


render_setup(SAMPLES)
haze = O['haze']; hm = haze.data.materials[0].node_tree.nodes['Principled Volume']
street = O['L_street']; hall = O['L_hall']; lap = O['L_laptop']; sky = O['L_sky']; ph_light = O['L_phone']
EXPOSURE = 0.0
if SHOT != 'window':
    for o in O:
        if o.name.startswith('far_window'):
            o.hide_render = True

# =========================================================================== shots
if SHOT == 'phone':
    frames(1, 96)  # 4 s loop
    ph = O['phone']; P0 = ph.location.copy()
    lens(50, 2.0, focus_obj=O['phone_screen'])
    move([(1, (1.58, 2.66, 0.30), (1.317, 3.007, 0.0)), (96, (1.58, 2.66, 0.30), (1.317, 3.007, 0.0))])
    ph_light.location = (0, 0, 0.06); ph_light.rotation_euler = (0, 0, 0)
    ph_light.data.size = 0.10; ph_light.data.size_y = 0.16; ph_light.data.energy = 0.035; ph_light.data.spread = math.radians(160)
    ph_light.visible_glossy = False
    # buzz bursts: phones buzz ~0.4 s, double-buzz pattern, then rest
    rr = random.Random(5)
    bursts = [(8, 17), (22, 31), (60, 70)]
    ph.keyframe_insert('location', frame=1); ph.keyframe_insert('rotation_euler', frame=1)
    for a, b in bursts:
        ph.location = P0; ph.keyframe_insert('location', frame=a - 1); ph.keyframe_insert('rotation_euler', frame=a - 1)
        for f in range(a, b + 1):
            ph.location = P0 + Vector((rr.uniform(-1, 1) * 0.0009, rr.uniform(-1, 1) * 0.0009, 0))
            ph.rotation_euler.z = math.radians(-17 + rr.uniform(-0.7, 0.7))
            ph.keyframe_insert('location', frame=f); ph.keyframe_insert('rotation_euler', frame=f)
        ph.location = P0; ph.rotation_euler.z = math.radians(-17)
        ph.keyframe_insert('location', frame=b + 1); ph.keyframe_insert('rotation_euler', frame=b + 1)
    for fc in fcurves(ph):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    sc.render.motion_blur_shutter = 0.9
    hide('haze')
    EXPOSURE = 0.4

elif SHOT == 'wide':
    frames(1, 145)  # 7 s
    lens(35, 2.8, focus=3.2)
    move([(1, (2.75, 0.30, 1.50), (1.55, 4.0, 0.95)), (144, (2.62, 0.62, 1.45), (1.55, 4.0, 0.95))])
    handheld(0.0008)
    hm.inputs["Density"].default_value = 0.010
    EXPOSURE = 0.5

elif SHOT == 'drip':
    frames(1, 72)  # 3 s seamless loop
    tip = O['aerator'].location.copy() + Vector((0.00146, 0, -0.0069))
    lens(100, 4.0, focus=0.17)
    cpos = tip + Vector((0.075, -0.115, -0.006))
    # tip sits ~30% down the frame so the game's 9% letterbox bars never cut the forming bead
    move([(1, cpos, tip + Vector((0, 0, -0.0068))), (72, cpos, tip + Vector((0, 0, -0.0068)))])
    # aerator screen: fine perforated mesh instead of a flat disc
    am = bpy.data.materials['aer_mesh']; nt = am.node_tree; P = nt.nodes['Principled BSDF']
    vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 1400
    tcn = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tcn.outputs['Object'], vo.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.25; mr.inputs['From Max'].default_value = 0.45
    nt.links.new(vo.outputs['Distance'], mr.inputs['Value'])
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    mx.inputs[6].default_value = (0.005, 0.005, 0.005, 1); mx.inputs[7].default_value = (0.6, 0.6, 0.6, 1)
    nt.links.new(mr.outputs['Result'], mx.inputs['Factor']); nt.links.new(mx.outputs[2], P.inputs['Base Color'])
    nt.links.new(mr.outputs['Result'], P.inputs['Metallic'])
    cam.data.dof.focus_distance = (tip - cpos).length
    # hanging bead: teardrop mesh hanging from origin
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=1.0)
    for v in bm.verts:
        z = v.co.z
        w = 1.0 - 0.55 * max(0, z) ** 2           # narrower toward the spout (neck)
        v.co = Vector((v.co.x * w, v.co.y * w, z - 1.0))
    bead = mesh_obj('bead', bm, bpy.data.materials['water'], 80); bead.location = tip
    def bk(f, s, sz=None, interp='BEZIER'):
        bead.scale = (s, s, sz or s); bead.keyframe_insert('scale', frame=f)
    bk(0, 0.0007); bk(56, 0.0024, 0.0027); bk(61, 0.0026, 0.0040); bk(62, 0.0007)
    bk(72, 0.0007); bk(128, 0.0024, 0.0027)
    for fc in fcurves(bead):
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
        kps = fc.keyframe_points
        for kp in kps:
            if abs(kp.co.x - 61) < 0.1:
                kp.interpolation = 'CONSTANT'
    # falling drop
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
    fall = mesh_obj('fall', bm, bpy.data.materials['water'], 80)
    z0 = tip.z - 0.0045
    for f in range(56, 74):
        t = max(0, (f - 62)) / FPS
        fall.location = (tip.x, tip.y, z0 - 0.5 * 9.81 * t * t); fall.keyframe_insert('location', frame=f)
        s = 0.0023
        wob = 0.12 * math.sin((f - 62) * 2.4) * math.exp(-(f - 62) * 0.15) if f >= 62 else 0
        fall.scale = (s * (1 + wob), s * (1 + wob), s * (1 - wob) * (1.15 if f >= 62 else 1)); fall.keyframe_insert('scale', frame=f)
        fall.hide_render = f < 62; fall.keyframe_insert('hide_render', frame=f)
    for fc in fcurves(fall):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR' if fc.data_path != 'hide_render' else 'CONSTANT'
    sc.render.motion_blur_shutter = 0.5
    # a practical kicker so the bead reads: the bathroom mirror bounce, motivated by the laptop
    bpy.ops.object.light_add(type='AREA', location=tip + Vector((-0.35, 0.05, 0.30))); k = bpy.context.object
    aim(k, tip); k.data.size = 0.15; k.data.energy = 0.6; k.data.color = (0.75, 0.85, 1.0); k.visible_camera = False
    bpy.ops.object.light_add(type='AREA', location=tip + Vector((-0.2, 0.35, -0.02))); k2 = bpy.context.object
    aim(k2, tip); k2.data.size = 0.2; k2.data.energy = 0.25; k2.data.color = (0.8, 0.88, 1.0); k2.visible_camera = False
    EXPOSURE = -0.2
    hide('haze')

elif SHOT == 'desk':
    frames(1, 145)
    lens(50, 1.8, focus=0.5)
    for o in O:
        if o.name.startswith(('chair', 'SchoolChair')):
            o.hide_render = True
    c0, c1 = Vector((2.50, 3.02, 0.94)), Vector((2.53, 3.12, 0.935))
    t0, t1 = Vector((3.00, 3.42, 0.845)), Vector((3.00, 3.48, 0.845))  # tilted up so the screen's red banner clears the game's letterbox
    move([(1, c0, t0), (144, c1, t1)])
    cd = cam.data
    cd.dof.focus_distance = (Vector((3.00, 3.00, 0.80)) - c0).length; cd.dof.keyframe_insert('focus_distance', frame=20)
    cd.dof.focus_distance = (Vector((2.93, 3.47, 0.83)) - c1).length; cd.dof.keyframe_insert('focus_distance', frame=110)
    hm.inputs['Density'].default_value = 0.02
    EXPOSURE = 0.3

elif SHOT == 'clock':
    frames(1, 121)
    ck = O['clock']; cp = ck.matrix_world @ Vector((0, -0.035, 0.033))
    c0 = cp + Vector((-0.20, -0.42, 0.085)); c1 = cp + Vector((-0.18, -0.385, 0.08))
    t0 = cp + Vector((0.05, 0.02, 0.05)); t1 = cp + Vector((0.05, 0.02, 0.05))
    lens(50, 1.6, focus=(cp - c0).length)
    move([(1, c0, t0), (120, c1, t1)])
    cam.data.dof.keyframe_insert('focus_distance', frame=1)
    cam.data.dof.focus_distance = (cp - c1).length; cam.data.dof.keyframe_insert('focus_distance', frame=120)
    bpy.ops.object.light_add(type='AREA', location=cp + Vector((-0.6, -0.5, 0.5))); k = bpy.context.object
    aim(k, cp); k.data.size = 0.8; k.data.energy = 0.8; k.data.color = (0.55, 0.65, 1.0); k.visible_camera = False
    col = bpy.data.materials['colon'].node_tree.nodes['Emission']
    for f in range(1, 146, 12):
        col.inputs['Strength'].default_value = 4.0 if (f // 12) % 2 == 0 else 0.0
        col.inputs['Strength'].keyframe_insert('default_value', frame=f)
    act = bpy.data.materials['colon'].node_tree.animation_data.action
    for fc in fcurves_action(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'CONSTANT'
    dust(cp + Vector((-0.08, -0.18, 0.12)), (0.2, 0.2, 0.15), n=600, seed=3)
    hm.inputs['Density'].default_value = 0.02
    EXPOSURE = 0.6

elif SHOT == 'floor':
    frames(1, 145)
    lens(40, 2.8, focus=1.35)
    move([(1, (2.30, 0.66, 1.00), (1.36, 1.46, 0.02)), (144, (2.22, 0.74, 0.97), (1.34, 1.51, 0.02))])
    hm.inputs['Density'].default_value = 0.01
    O['door_hinge'].rotation_euler.z = math.radians(-12)   # a little further ajar than the other shots, still a narrow wedge

elif SHOT == 'window':
    frames(1, 144)
    lens(85, 2.0)
    c = Vector((1.62, 3.80, 1.62)); t = Vector((1.48, 4.49, 1.66))
    cam.data.dof.focus_distance = (Vector((1.48, 4.49, 1.66)) - c).length
    move([(1, c, t), (144, c + Vector((0.0, 0.05, 0.0)), t + Vector((0.0, 0.0, 0.0)))])
    # running drops on the outer pane: stick-slip slides with a thin wet trail behind each
    rr = random.Random(21); wm = bpy.data.materials['water']
    yglass = O['glass0'].location.y + 0.0021
    for i in range(16):
        x0 = t.x + rr.uniform(-0.17, 0.17); ztop = t.z + rr.uniform(-0.02, 0.16)
        r = rr.uniform(0.0016, 0.0032)
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1.0)
        d = mesh_obj(f'run{i}', bm, wm, 80); d.scale = (r, r * 0.45, r * 1.35)
        tr = cyl(f'trail{i}', 1.0, 1.0, (0, 0, 0), wm, verts=12); tr.data.transform(Matrix.Translation((0, 0, -0.5)))
        tr.scale = (r * 0.16, r * 0.07, 0.0001)
        z = ztop; x = x0; f = 1 + rr.randint(0, 60); moving = False
        d.location = (x, yglass, z); d.keyframe_insert('location', frame=1); tr.location = (x0, yglass, ztop)
        tr.keyframe_insert('scale', frame=1); tr.keyframe_insert('location', frame=1)
        while f < 175:
            if moving:
                dur = rr.randint(4, 14); dz = rr.uniform(0.012, 0.05)
                z -= dz; x += rr.uniform(-0.004, 0.004)
            else:
                dur = rr.randint(10, 50)
            f += dur
            d.location = (x, yglass, z); d.keyframe_insert('location', frame=f)
            tr.scale = (r * 0.16, r * 0.07, max(0.0001, ztop - z)); tr.keyframe_insert('scale', frame=f)
            tr.location = (x0 + (x - x0) * 0.5, yglass, ztop); tr.keyframe_insert('location', frame=f)
            moving = not moving
    # rain falling through the streetlight outside
    rm = mat('rain', (0.8, 0.85, 0.9), 0.2, **{'Transmission Weight': 0.6})
    for i in range(260):
        p = Vector((t.x + rr.uniform(-2.5, 3.5), t.y + rr.uniform(0.6, 7.0), 0))
        o = cyl(f'rainfall{i}', 0.0007, 0.035, (p.x, p.y, 0), rm, verts=5)
        o.visible_shadow = False
        top, bot = t.z + 4.0, t.z - 4.0; per = int(rr.uniform(26, 34)); ph = rr.randint(0, per)
        o.location.z = top; o.keyframe_insert('location', index=2, frame=1 - ph)
        o.location.z = bot; o.keyframe_insert('location', index=2, frame=1 - ph + per)
        for fc in fcurves(o):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'
            fc.modifiers.new('CYCLES')
    hm.inputs['Density'].default_value = 0.012

elif SHOT == 'bed':
    frames(1, 169)
    lens(50, 2.0)
    # panned a touch right so the empty charger cable and its LED sit inside the frame
    move([(1, (0.62, 2.05, 1.02), (0.58, 3.98, 0.70)), (168, (0.61, 2.22, 0.99), (0.58, 3.98, 0.70))])
    cam.data.dof.focus_distance = 1.85
    hm.inputs['Density'].default_value = 0.012
    # streetlight spill skimming low across the bed from the window side: a cool rim on the comforter folds
    bpy.ops.object.light_add(type='AREA', location=(0.95, 3.85, 0.92)); rl = bpy.context.object; rl.name = 'L_rim'
    aim(rl, (0.40, 2.55, 0.62)); rl.data.shape = 'RECTANGLE'; rl.data.size = 0.9; rl.data.size_y = 0.12
    rl.data.energy = 1.6; rl.data.color = (0.72, 0.84, 1.0); rl.data.spread = math.radians(35)
    rl.visible_camera = False; rl.visible_glossy = False; rl.visible_volume_scatter = False

sc.view_settings.exposure = EXPOSURE
if os.environ.get('ROOM_DEBUG'):
    exec(open(os.environ['ROOM_DEBUG']).read())
if MODE == 'still':
    f = FRAME or (sc.frame_start + sc.frame_end) // 2
    sc.frame_set(f)
    os.makedirs(os.path.join(WORK, 'stills'), exist_ok=True)
    sc.render.filepath = os.path.join(WORK, 'stills', f'{SHOT}.png')
    bpy.ops.render.render(write_still=True)
else:
    d = os.path.join(WORK, 'frames', SHOT); os.makedirs(d, exist_ok=True)
    sc.render.filepath = os.path.join(d, '####')
    sc.render.use_overwrite = False; sc.render.use_placeholder = True   # resumable
    sc.frame_step = int(os.environ.get('ROOM_STEP', STEP.get(SHOT, 1)))   # slow static moves: every 2nd frame, post.py blends the gaps
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, f'shot_{SHOT}.blend'))
    bpy.ops.render.render(animation=True)
