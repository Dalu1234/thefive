import bpy, sys, math
from mathutils import Vector, Matrix
import os
S = os.environ.get('CUTSCENE_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')) + '/'
bpy.ops.wm.open_mainfile(filepath=S + 'base.blend')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='POSE')

# World-ish directions for each bone (armature space: z up, -y forward).
POSE = {
  'pelvis': (0, 0.55, 1),
  'spine_01': (0, -0.25, 1),
  'spine_02': (0, -0.6, 1),
  'spine_03': (0, -0.95, 0.75),
  'neck_01': (0, -1, 0.05),
  'head': (0, -0.55, -1),
  'clavicle_l': (1, -0.55, -0.1), 'clavicle_r': (-1, -0.55, -0.1),
  'upperarm_l': (0.25, -0.75, -0.6), 'upperarm_r': (-0.25, -0.75, -0.6),
  'lowerarm_l': (-0.9, -0.5, -0.05), 'lowerarm_r': (0.9, -0.5, 0.05),
  'hand_l': (-1, -0.2, -0.3), 'hand_r': (1, -0.2, -0.2),
  'thigh_l': (0.12, -1, 0.95), 'thigh_r': (-0.12, -1, 0.95),
  'calf_l': (0.02, 0.3, -1), 'calf_r': (-0.02, 0.3, -1),
  'foot_l': (0.05, -1, -0.35), 'foot_r': (-0.05, -1, -0.35),
}
import json
if len(sys.argv) > 1 and sys.argv[-1].endswith('.json'):
    POSE.update({k: tuple(v) for k, v in json.load(open(sys.argv[-1])).items()})

def aim(pb, d):
    bone = pb.bone
    rest = bone.matrix_local.to_3x3()
    rest_y = rest.col[1].normalized()
    R = rest_y.rotation_difference(Vector(d).normalized()).to_matrix()
    # head stays where the posed parent puts it
    head = pb.head.copy() if pb.parent is None else (pb.parent.matrix @ (pb.parent.bone.matrix_local.inverted() @ bone.head_local.to_4x4() if False else Vector((0,0,0))))
    m = (R @ rest).to_4x4()
    m.translation = pb.matrix.translation
    pb.matrix = m
    bpy.context.view_layer.update()

order = [b.name for b in rig.data.bones]  # parents come first
for name in order:
    if name in POSE:
        aim(rig.pose.bones[name], POSE[name])
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()
# Drop to the ground.
dg = bpy.context.evaluated_depsgraph_get()
ev = body.evaluated_get(dg)
low = min((body.matrix_world @ v.co).z for v in ev.data.vertices)
rig.location.z -= low
bpy.ops.wm.save_as_mainfile(filepath=S + 'posed.blend')
