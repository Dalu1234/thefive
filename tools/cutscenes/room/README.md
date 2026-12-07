# Empty dorm room clips

Eight short clips of her empty dorm room at night, rendered in Blender (Cycles). They live in `public/cutscenes/room/` as `<shot>.mp4` with a poster frame `<shot>.jpg`:

| shot | length | what it is |
|---|---|---|
| `phone` | 4 s loop | phone face up on the rug, screen on, buzzing in three bursts. The right ~45% of the frame is empty rug for the notification cards. |
| `drip` | 3 s loop | macro of the sink tap: a drop swells, falls, and the next one starts |
| `wide` | 6 s | the room from the door: bed, window with blinds, desk. Slow push in. |
| `desk` | 6 s | laptop light on a cold noodle cup, cans and a legal pad. Slow slide with a rack focus. |
| `clock` | 5 s | bedside clock at 3:47. The colon blinks. Dust in the air. |
| `floor` | 6 s | what she dropped by the door, in the hallway light from the door left ajar: grey hoodie (hood, drawstrings, pocket), white sneakers (one kicked over), backpack face down at the edge of the light with notebooks spilling out, green work apron with its name tag. Mostly in shadow. |
| `window` | 6 s | rain on the glass through the blinds, street lights out of focus |
| `bed` | 7 s | the empty bed, dented pillow, kicked-off comforter catching a little streetlight, and the charger cable across the sheet with its LED still lit and nothing on the end. Very slow push. This is the last shot before the drawing. |

The camera moves are eased, so the game can hold the last frame.

- **Letterbox:** the game covers the top and bottom ~9% of each clip (34 of 384 px). Nothing important is framed in those bands.
- **Drip sound sync:** the 3 s loop is 72 frames. The drop lets go of the tap at frame 62 (2542 ms into the loop), leaves the bottom of the frame about 3 frames later, and would hit the basin at about 2740 ms. It never shows the impact. A new bead starts swelling right away, and frame 72 runs back into frame 1.

## Rebuild

You need Blender 5.0 and Python 3 with Pillow and numpy. Big files go in a work folder outside the repo:

```bash
export ROOM_WORK="$TEMP/room"          # any folder outside the repo
B="/c/Program Files/Blender Foundation/Blender 5.0/blender.exe"
python fetch.py "$ROOM_WORK/assets"    # Poly Haven assets (CC0)
python images.py "$ROOM_WORK/img"      # flat images: laptop page, wallpaper, photos, notes
"$B" --background --python cloth.py    # cloth sims: comforter, pillow dent, hoodie, apron
"$B" --background --python build.py    # the room -> $ROOM_WORK/room.blend
"$B" --background --python extras.py   # floor pile, sneakers, backpack, cable LED -> $ROOM_WORK/room_x.blend
bash render_all.sh                     # render, finish, encode and poster every shot
```

- To test one shot as a still, run `"$B" --background --python shot.py -- <shot> still 128`. It goes to `$ROOM_WORK/stills/`.
- `render_all.sh phone bed` renders only those shots. The frames can be resumed: if a render stops, run it again.
- `SAMPLES` sets the Cycles samples (default 64, which is what the clips were made with).
- The slow, near-static shots (`wide`, `desk`, `clock`, `floor`, `bed`) render every 2nd frame. `post.py` fills in the missing frames as 50/50 blends. To render every frame, empty `STEP` in `shot.py`.

## How it works

- `lib.py` holds the room layout (in metres) and helpers for models and materials.
- `build.py` models the room and props, sets up the materials and lights, and saves the file. Lights: a cold street lamp through the blinds, the laptop screen, the hallway light through the door left ajar, a dim sky outside, and the red clock.
- `extras.py` is a second pass for the `floor` and `bed` shots. It cloth-sims a hoodie with a hood, drawstrings, kangaroo pocket and ribbed cuffs. It also models the sneakers, lays the backpack face down beside the hoodie with its spill (each prop is nudged until it clears the others, so nothing on the floor cuts into anything else), softens the pillow, and runs the charger cable across the sheet to a plug with a lit LED. `shot.py` uses `room_x.blend` when it exists. The `wide`, `desk`, `clock`, `window`, `phone` and `drip` clips were rendered before this pass, from `room.blend`.
- `shot.py` sets up each shot: lens, focus, camera move and animation (phone buzz, drip, blinking colon, rain on the glass).
- `post.py` adds a film finish: halation, a little lens fringing, vignette, a cool lift in the blacks, and grain.
- `encode.py` uses Blender's own FFmpeg to encode H.264 MP4 at 24 fps, with no audio.

Render settings: Cycles on the GPU (OptiX), 64 samples with adaptive sampling, OpenImageDenoise, motion blur on, AgX "Medium High Contrast", 1024x768. The lenses are 35 to 100 mm. A thin haze fills the room.

## Assets (all CC0, from Poly Haven, polyhaven.com)

Textures: `laminate_floor_02`, `concrete_block_wall` (painted cinder block), `dirty_carpet` (rug), `jogging_melange` (hoodie), `knitted_fleece` (comforter), `stretch_poplin` (sheets, pillowcase, backpack), `denim_fabric` (apron weave), `oak_veneer_01` (furniture). `cotton_jersey`, `polar_fleece` and `plastered_wall_04` are fetched but not used.

Models: `SchoolChair_01`, `office_notepads`, `stationery_supplies`, `plastic_crate_01`, `cardboard_box_01`, `decorative_book_set_01`, `binder_notebook`.

HDRIs: `modern_buildings_night` (outside the window). `street_lamp` is fetched but not used.

Poly Haven assets are CC0 (public domain): https://polyhaven.com/license. Everything else (room, bed, laptop, phone, clock, sink, cans, cup, cloth, hoodie, sneakers, backpack) is modelled in the scripts. The flat images come from `images.py`. None of them has readable text or a brand.
