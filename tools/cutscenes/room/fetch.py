# Download the CC0 Poly Haven assets the room uses (textures 2k jpg, models 2k gltf, HDRIs 2k hdr).
# Usage: python fetch.py <asset dir>
import json, os, sys, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('TEMP', '.'), 'room_assets')
UA = {'User-Agent': 'blender-asset-fetch'}

TEXTURES = ['laminate_floor_02', 'concrete_block_wall', 'plastered_wall_04', 'dirty_carpet',
            'jogging_melange', 'cotton_jersey', 'polar_fleece', 'oak_veneer_01', 'stretch_poplin',
            'denim_fabric', 'knitted_fleece']
MODELS = ['SchoolChair_01', 'office_notepads', 'stationery_supplies', 'plastic_crate_01',
          'cardboard_box_01', 'decorative_book_set_01', 'binder_notebook']
HDRIS = ['modern_buildings_night', 'street_lamp']
MAPS = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'Displacement': 'disp'}


def get(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req) as r, open(dst, 'wb') as f:
        f.write(r.read())
    print('got', dst)


def files(asset):
    req = urllib.request.Request('https://api.polyhaven.com/files/' + asset, headers=UA)
    return json.load(urllib.request.urlopen(req))


for t in TEXTURES:
    d = files(t)
    for k, short in MAPS.items():
        if k in d:
            get(d[k]['2k']['jpg']['url'], os.path.join(OUT, 'tex', t, f'{short}.jpg'))
for m in MODELS:
    d = files(m)
    kind = 'gltf' if 'gltf' in d else 'blend'
    g = d[kind]['2k'][kind]
    base = os.path.join(OUT, 'models', m)
    get(g['url'], os.path.join(base, m + '.' + kind))
    for rel, inc in g['include'].items():
        get(inc['url'], os.path.join(base, rel))
for h in HDRIS:
    get(files(h)['hdri']['2k']['hdr']['url'], os.path.join(OUT, 'hdri', h + '.hdr'))
print('done')
