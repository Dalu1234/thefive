# Breakdown aftermath plates

The breakdown's aftermath plays: the phone and the empty room (Blender clips in `public/cutscenes/room/`, made by the scripts in `room/`), then two drawings:

- `kid.jpg`: her as a little kid, in ink. Supplied art, scaled to 768 px tall and padded with white to 1024x768. The words are lettered in-game.
- `page.jpg`: the black-and-white manga page with her in the corner, under DAY OVER. Generated in ChatGPT and resized to 1024x768.

The older plates below (the phone stills, the moon shots) are no longer used, but these scripts can still render them.

The aftermath of the Day 1 breakdown is made of rendered plates in `public/cutscenes/`. These scripts make them. The look is meant to work like a real animation pipeline: a 3D set and figure, real light, then a painterly pass on top.

You need:

- **Blender 5.0** with the **MPFB** extension (MakeHuman for Blender, from extensions.blender.org).
- **Python 3** with Pillow and numpy.

Intermediate files go to `tools/cutscenes/work/`, or to the folder in `CUTSCENE_WORK` if you set it.

## Steps

```powershell
$B = "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"
$T = "tools\cutscenes"
New-Item -ItemType Directory -Force "$T\work" | Out-Null
& $B --background --python "$T\build.py" -- "$T\work\base.blend"   # MakeHuman figure + rig
& $B --background --python "$T\pose.py" -- "$T\p3.json"           # knees to chest, head down
& $B --background --python "$T\dress.py"                           # hoodie, sweats, hood
& $B --background --python "$T\wide.py"                            # WIDE: red moon, wet ground
& $B --background --python "$T\shots.py" -- alone.png alone "$T\work\screen_hurt.png"
python "$T\screen.py" '<thread json>' "$T\work\screen_hurt.png"   # one per phone variant
& $B --background --python "$T\shots.py" -- phone_hurt.png phone "$T\work\screen_hurt.png"
python "$T\post.py" work\wide.png work\wide_post.png 414,413,212 610
python "$T\post.py" work\alone.png work\alone_post.png 527,405,100 497
python "$T\post.py" work\phone_hurt.png work\phone_hurt_post.png none -400 soft
```

Then save each `*_post.png` as a JPEG, quality 90, in `public/cutscenes/` (`wide`, `alone`, `phone-hurt`, `phone-worry`, `phone-notify`).

`post.py` takes a few arguments:

- The moon's centre and radius in pixels (or `none`), used for the brush swirl.
- The horizon height in pixels, used for the fog line.
- `soft` for the phone, which skips the paint filter so the text stays readable.

The phone variants and their messages are in `src/data/breakdown.ts` (`phoneFor`).
