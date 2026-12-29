"""Draws every haircut, each fade height, the big heads for the stage (@2) and the barbers of the sample shops, four at a time. Original artwork.
Needs `pip install bpy scikit-image pillow` (Blender without its window). About half an hour on four cores: python3 assets/drawings/make.py [a folder for the full-size pictures]
Pictures that are already in that folder are kept, so delete one to draw it again. The small ones land in src/pictures/ and src/demo/team/."""
import sys, os, subprocess, time, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', '..', 'src'); FOLDER = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'fadeline-heads'); OUT = FOLDER + '/'; os.makedirs(OUT, exist_ok=True)
TEAM = { # the made-up barbers of the sample shops
 'ahmad': ('full', dict(skin='brown', hair='black'), 'navy', dict(nose=1.08)), 'second': ('slick', dict(skin='tan', hair='black'), 'white', dict(jaw=1.04, nose=1.0)), 'yousef': ('beard', dict(skin='olive', hair='brown'), 'wine', dict(nose=1.16)),
 'salim': ('quiff', dict(skin='tan', hair='black', beard='stub'), 'green', {}), 'nir': ('curls', dict(skin='light', hair='brown'), 'cream', dict(jaw=.97)), 'haitham': ('crop', dict(skin='olive', hair='black', beard='stub'), 'black', dict(nose=1.1)), 'murad': ('bald', dict(skin='brown', hair='black'), 'gold', dict(nose=1.14, jaw=1.05)),
 'noor': ('side', dict(skin='tan', hair='black', beard='stub'), 'white', dict(jaw=.98)), 'ihab': ('afro', dict(skin='brown', hair='black'), 'red', dict(nose=1.1, lip=1.2)), 'itai': ('knot', dict(skin='light', hair='chestnut', beard='full'), 'blue', {}),
 'jamal': ('buzz', dict(skin='deep', hair='black'), 'cream', dict(nose=1.15, lip=1.3)), 'dror': ('full', dict(skin='light', hair='copper'), 'green', dict(nose=1.05)), 'anwar': ('fade', dict(skin='brown', hair='black'), 'black', dict(nose=1.08, lip=1.1)), 'ramzi': ('slick', dict(skin='olive', hair='ash', beard='tash'), 'wine', dict(nose=1.12)), 'adnan': ('side', dict(skin='olive', hair='brown', beard='full'), 'navy', {}) }
CAN = ['fade', 'quiff', 'side', 'curls', 'beard', 'slick', 'crop', 'knot', 'full']
ARTS = ['fade', 'quiff', 'buzz', 'side', 'curls', 'beard', 'slick', 'bald', 'crop', 'afro', 'knot', 'full']
jobs = [('cut', a, None) for a in ARTS] + [('team', n, None) for n in TEAM] + [('cut', a, f) for a in CAN for f in ('low', 'mid', 'high')] + [('big', a, None) for a in ARTS]
name = lambda j: j[1] + ('-' + j[2] if j[2] else '') + '@2' * (j[0] == 'big')
if len(sys.argv) > 2:
    sys.path.insert(0, HERE); from cuts import *; import heads as H
    k = int(sys.argv[2])
    for j in jobs[k::4]:
        out = OUT + name(j) + '.png'
        if os.path.exists(out): continue
        if j[0] == 'cut' and j[2] and CUTS[j[1]]['fade'] == j[2]: continue
        t = time.time(); clean(); bpy.context.scene.render.threads_mode = 'FIXED'; bpy.context.scene.render.threads = 1
        if j[0] != 'team': build(CUTS[j[1]], j[2])
        else: art, more, wear, face = TEAM[j[1]]; build({**CUTS[art], **more}, wear=wear, seed=20 + jobs.index(j), **face)
        render(out, *((800, 928, 24) if j[0] == 'big' else (440, 510, 28))); print(name(j), round(time.time() - t), flush=True)
else:
    from PIL import Image
    [p.wait() for p in [subprocess.Popen([sys.executable, __file__, FOLDER, str(k)]) for k in range(4)]]
    for j in jobs:
        if not os.path.exists(OUT + name(j) + '.png'): continue
        im = Image.open(OUT + name(j) + '.png').convert('RGBA'); team = j[0] == 'team'
        if team: im = im.resize((300, 348), Image.LANCZOS)
        im.save(os.path.join(SRC, 'demo/team' if team else 'pictures', name(j) + '.webp'), quality=76, method=6, alpha_quality=80)
