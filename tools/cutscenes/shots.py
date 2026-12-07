# Extra shots from the same set: ALONE (very wide) and PHONE (close on the floor).
import bpy, math, sys
from mathutils import Vector, Euler
import os
S = os.environ.get('CUTSCENE_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')) + '/'
shot = sys.argv[-2]; screen = sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=S + 'wide.blend')
sc = bpy.context.scene; cam = sc.camera
FIG = Vector((-0.1, -0.2, 0.55))
moon = next(o for o in bpy.data.objects if o.name.startswith('Sphere'))
def aim(o, target): o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()

# The phone, face up by her feet, screen on.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.12, -0.62, 0.0045)); ph = bpy.context.object
ph.scale = (0.036, 0.076, 0.0045); ph.rotation_euler = (0, 0, math.radians(-12))
bpy.ops.object.transform_apply(scale=True)
bv = ph.modifiers.new('b', 'BEVEL'); bv.width = 0.006; bv.segments = 6
pm = bpy.data.materials.new('case'); pm.use_nodes = True; P = pm.node_tree.nodes['Principled BSDF']
P.inputs['Base Color'].default_value = (0.01, 0.01, 0.012, 1); P.inputs['Roughness'].default_value = 0.25; P.inputs['Metallic'].default_value = 0.6
ph.data.materials.append(pm)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0.12, -0.62, 0.00905)); scr = bpy.context.object
scr.scale = (0.033, 0.0715, 1); scr.rotation_euler = (0, 0, math.radians(-12))
sm = bpy.data.materials.new('screen'); sm.use_nodes = True; n = sm.node_tree.nodes; l = sm.node_tree.links
img = n.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(screen)
em = n.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 3.2
gl = n.new('ShaderNodeBsdfPrincipled'); gl.inputs['Base Color'].default_value = (0, 0, 0, 1); gl.inputs['Roughness'].default_value = 0.02
ad = n.new('ShaderNodeAddShader'); l.new(img.outputs['Color'], em.inputs['Color']); l.new(em.outputs[0], ad.inputs[0]); l.new(gl.outputs[0], ad.inputs[1])
l.new(ad.outputs[0], n['Material Output'].inputs['Surface']); scr.data.materials.append(sm)
# Screen light spilling onto the wet floor and her feet.
bpy.ops.object.light_add(type='AREA', location=(0.12, -0.62, 0.02)); sl = bpy.context.object
sl.data.size = 0.08; sl.data.energy = 1.2; sl.data.color = (0.5, 0.85, 1.0); sl.rotation_euler = (math.pi, 0, 0); sl.data.specular_factor = 0
# Drops on the glass.
wm = bpy.data.materials.new('drop'); wm.use_nodes = True; P = wm.node_tree.nodes['Principled BSDF']
P.inputs['Transmission Weight'].default_value = 1; P.inputs['Roughness'].default_value = 0; P.inputs['IOR'].default_value = 1.33
import random; random.seed(4)
for i in range(3):
    lx, ly = random.uniform(-0.02, 0.02), random.uniform(-0.05, 0.05)
    p = Vector((lx, ly, 0)); p.rotate(Euler((0, 0, math.radians(-12))))
    r = random.uniform(0.0009, 0.0018)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0.12 + p.x, -0.62 + p.y, 0.0092), segments=24, ring_count=12)
    d = bpy.context.object; d.scale = (r, r * random.uniform(0.9, 1.4), r * 0.45); d.data.materials.append(wm); bpy.ops.object.shade_smooth()

if shot == 'phone':
    tgt = Vector((0.12, -0.6, 0.0))
    cam.location = tgt + Vector((0.02, -0.2, 0.14)); cam.data.lens = 62
    aim(cam, Vector((0.122, -0.615, 0.0)))
    # Red moonlight grazing the wet floor from behind her.
    bpy.ops.object.light_add(type='AREA', location=(0.0, 1.2, 0.25)); gr = bpy.context.object
    gr.data.size = 1.5; gr.data.energy = 140; gr.data.color = (1.0, 0.2, 0.08); aim(gr, (0.1, -0.5, 0.0))
    cam.data.dof.focus_object = scr; cam.data.dof.aperture_fstop = 6.0
    sc.render.resolution_x, sc.render.resolution_y = 1024, 768
elif shot == 'alone':
    cam.location = FIG + Vector((9.2, 3.4, 0)) * 2.6 + Vector((0, 0, 0.7)); cam.data.lens = 60
    dF = (FIG - cam.location).normalized(); dM = (moon.location - cam.location).normalized()
    aim(cam, cam.location + (dF * 0.6 + dM * 0.4) + Vector((0, 0, 0.06)))
    g = bpy.data.materials['ground'].node_tree.nodes
    for nd in g:
        if nd.type == 'BUMP': nd.inputs['Strength'].default_value = 0.02
    cam.data.dof.use_dof = False
sc.render.filepath = S + (sys.argv[-3] if len(sys.argv) > 3 and sys.argv[-3].endswith('.png') else shot + '.png')
bpy.ops.render.render(write_still=True)
