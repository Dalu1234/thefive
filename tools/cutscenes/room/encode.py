# Encode a folder of PNG frames to H.264 MP4 with Blender's own FFmpeg (video sequencer, no audio).
# Usage: blender --background --factory-startup --python encode.py -- <frames dir> <out.mp4> [crf: HIGH|MEDIUM|PERC_LOSSLESS]
import bpy, os, sys, glob

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
crf = argv[2] if len(argv) > 2 else 'HIGH'
files = sorted(glob.glob(os.path.join(src, '*.png')))
sc = bpy.context.scene
se = sc.sequence_editor_create()
coll = se.strips if hasattr(se, 'strips') else se.sequences
st = coll.new_image('frames', files[0], 1, 1)
for f in files[1:]:
    st.elements.append(os.path.basename(f))
sc.frame_start, sc.frame_end = 1, len(files)
sc.render.fps = 24; sc.render.fps_base = 1
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1024, 768, 100
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
im = sc.render.image_settings
im.media_type = 'VIDEO'; im.file_format = 'FFMPEG'
ff = sc.render.ffmpeg
ff.format = 'MPEG4'; ff.codec = 'H264'; ff.constant_rate_factor = crf; ff.ffmpeg_preset = 'BEST'
ff.gopsize = 24; ff.use_max_b_frames = True; ff.max_b_frames = 2
ff.audio_codec = 'NONE'
sc.render.filepath = out
sc.render.use_file_extension = False
bpy.ops.render.render(animation=True)
print('encoded', len(files), 'frames ->', out)
