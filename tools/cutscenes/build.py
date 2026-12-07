import bpy, sys, math
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
bpy.ops.wm.read_factory_settings(use_empty=True)
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=0.0, age=0.4, muscle=0.35, weight=0.4, height=0.45, proportions=0.6, cupsize=0.4)
macro['race'] = {'asian':0.2,'caucasian':0.3,'african':0.5}
body = HumanService.create_human(macro_detail_dict=macro)
rig = HumanService.add_builtin_rig(body, 'game_engine')
print('BODY', body.name, body.dimensions[:])
for b in rig.data.bones:
    print('BONE', b.name, tuple(round(v,3) for v in b.head_local), tuple(round(v,3) for v in b.tail_local), b.parent.name if b.parent else None)
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
