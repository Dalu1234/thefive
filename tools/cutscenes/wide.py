import bpy, math, sys
from mathutils import Vector
import os
S = os.environ.get('CUTSCENE_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')) + '/'
OUT = sys.argv[-1] if sys.argv[-1].endswith('.png') else S + 'wide.png'
bpy.ops.wm.open_mainfile(filepath=S + 'dressed.blend')
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 1024, 768
sc.render.film_transparent = False
ee = sc.eevee
for k, v in dict(use_raytracing=True, taa_render_samples=64, volumetric_tile_size='4', volumetric_samples=96, use_volumetric_shadows=True, volumetric_end=200).items():
    try: setattr(ee, k, v)
    except Exception as e: print('skip', k, e)
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Punchy'
except Exception: pass

def mat(name, base=(0,0,0), rough=0.5, emit=None, strength=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*base, 1); p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    return m

body = bpy.data.objects['Human']
cloth = bpy.data.objects['Clothes']; hood = bpy.data.objects['Hood']
skin = mat('skin', (0.12, 0.06, 0.05), 0.6)
fabric = mat('fabric', (0.02, 0.022, 0.025), 0.9)
for o, m in ((body, skin), (cloth, fabric), (hood, fabric)):
    o.data.materials.clear(); o.data.materials.append(m)

# The figure faces -Y. Put the moon behind her and a bit to the side, camera low behind-right.
world = bpy.data.worlds.new('W'); sc.world = world; world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
wn['Background'].inputs[1].default_value = 1.0
tc = wn.new('ShaderNodeTexCoord'); nz = wn.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 12; nz.inputs['Distortion'].default_value = 2.2
wl.new(tc.outputs['Generated'], nz.inputs['Vector'])
rp = wn.new('ShaderNodeValToRGB'); a0, a1 = rp.color_ramp.elements
a0.position = 0.25; a0.color = (0.0, 0.025, 0.028, 1); a1.position = 0.8; a1.color = (0.02, 0.32, 0.28, 1)
wl.new(nz.outputs['Fac'], rp.inputs['Fac']); wl.new(rp.outputs['Color'], wn['Background'].inputs[0])
vol = wn.new('ShaderNodeVolumePrincipled'); vol.inputs['Density'].default_value = 0.0035
vol.inputs['Color'].default_value = (0.4, 0.9, 0.85, 1); vol.inputs['Anisotropy'].default_value = 0.65


# Ground: black, wet, with puddle variation in roughness.
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0)); ground = bpy.context.object
gm = mat('ground', (0.008, 0.012, 0.012), 0.2); nt = gm.node_tree
tco = nt.nodes.new('ShaderNodeTexCoord'); noise = nt.nodes.new('ShaderNodeTexNoise'); nt.links.new(tco.outputs['Object'], noise.inputs['Vector']); noise.inputs['Scale'].default_value = 1.6; noise.inputs['Detail'].default_value = 6
ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.45; ramp.color_ramp.elements[0].color = (0.03,0.03,0.03,1); ramp.color_ramp.elements[1].position = 0.6; ramp.color_ramp.elements[1].color = (0.6,0.6,0.6,1)
nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Roughness'])
bn = nt.nodes.new('ShaderNodeBump'); rn = nt.nodes.new('ShaderNodeTexNoise'); rn.inputs['Scale'].default_value = 40; bn.inputs['Strength'].default_value = 0.05
nt.links.new(tco.outputs['Object'], rn.inputs['Vector']); nt.links.new(rn.outputs['Fac'], bn.inputs['Height']); nt.links.new(bn.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
ground.data.materials.append(gm)

# The moon: huge and far, so the long lens stacks it right behind her.
FIG = Vector((-0.1, -0.2, 0.55))
CAM = FIG + Vector((9.2, 3.4, -0.3))
fwd = (FIG - CAM).normalized(); right = fwd.cross(Vector((0, 0, 1))).normalized(); up = right.cross(fwd)
TARGET = FIG + right * 0.5 + up * 0.42
MOON = CAM + ((FIG + right * 0.18 + up * 0.3) - CAM).normalized() * 80
bpy.ops.mesh.primitive_uv_sphere_add(radius=5.6, location=MOON, segments=96, ring_count=48); moon = bpy.context.object
mm = bpy.data.materials.new('moon'); mm.use_nodes = True; n = mm.node_tree.nodes; l = mm.node_tree.links
em = n.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.6
tx = n.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = 1.4; tx.inputs['Detail'].default_value = 8
cr = n.new('ShaderNodeValToRGB'); e0, e1 = cr.color_ramp.elements
e0.position = 0.3; e0.color = (0.55, 0.01, 0.02, 1); e1.position = 0.75; e1.color = (1.0, 0.12, 0.04, 1)
tx2 = n.new('ShaderNodeTexNoise'); tx2.inputs['Scale'].default_value = 9; tx2.inputs['Detail'].default_value = 14; tx2.inputs['Roughness'].default_value = 0.7
mx = n.new('ShaderNodeMix'); mx.data_type = 'FLOAT'; mx.inputs['Factor'].default_value = 0.4
l.new(tx.outputs['Fac'], mx.inputs['A']); l.new(tx2.outputs['Fac'], mx.inputs['B'])
l.new(mx.outputs['Result'], cr.inputs['Fac'])
lw = n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
limb = n.new('ShaderNodeMix'); limb.data_type = 'RGBA'; limb.blend_type = 'MULTIPLY'
l.new(lw.outputs['Facing'], limb.inputs['Factor']); l.new(cr.outputs['Color'], limb.inputs['A']); limb.inputs['B'].default_value = (0.35, 0.05, 0.06, 1)
l.new(limb.outputs['Result'], em.inputs['Color'])
l.new(em.outputs[0], n['Material Output'].inputs['Surface'])
moon.data.materials.append(mm); moon.visible_shadow = False

# Key: the moon's light, a big warm area light just in front of it -> rim on her.
def light(kind, loc, energy, color, size=1, aim=None):
    bpy.ops.object.light_add(type=kind, location=loc); L = bpy.context.object
    L.data.energy = energy; L.data.color = color
    if kind == 'AREA': L.data.size = size
    if kind == 'SPOT': L.data.spot_size = math.radians(size); L.data.spot_blend = 0.6
    if aim is not None:
        d = (Vector(aim) - Vector(loc)); L.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    L.data.specular_factor = 0.0 if kind == 'AREA' else 1.0
    return L
rim = MOON.copy(); rim = FIG + (rim - FIG).normalized() * 4
light('SPOT', tuple(rim), 2500, (1.0, 0.25, 0.12), 30, aim=tuple(FIG))
light('AREA', tuple(FIG + (MOON - FIG).normalized() * 6 + Vector((2.5, 0, 0))), 1500, (1.0, 0.3, 0.15), 3, aim=tuple(FIG))
# Cold fill from the city behind the camera, very low.
light('AREA', (3, 6, 3), 120, (0.35, 0.8, 0.85), 6, aim=(0, 0, 0.4))
# A sliver of phone light on the ground by her feet.
ph = light('POINT', (0.25, -0.45, 0.04), 2.5, (0.5, 0.9, 1.0)); ph.data.specular_factor = 0

# Camera: low, behind and to the right, long lens.
cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = CAM; cam.data.lens = 105
cam.rotation_euler = (TARGET - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.dof.use_dof = True; cam.data.dof.focus_object = body; cam.data.dof.aperture_fstop = 2.8
cam.data.sensor_width = 36
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=S + 'wide.blend')
