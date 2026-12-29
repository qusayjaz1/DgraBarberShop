"""Draws what hangs in the sky (the caps of the barber pole, scissors, a comb and the face from the logo) into src/sky/, and the four things on the shelf into src/pictures/.
Needs `pip install bpy pillow`: python3 assets/drawings/things.py pole_cap scissors comb face tin bottle oil pocket"""
import bpy, numpy as np, math, sys, re, os, tempfile
from mathutils import Vector
from PIL import Image, ImageFilter
which = sys.argv[1:]; HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', '..', 'src'); OUT = SRC + '/sky/'; TMP = os.path.join(tempfile.gettempdir(), 'fadeline-t-'); LOGO = open(SRC + '/logo.tsx').read()
def metal(name, col, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = rough; return m
def start(W, H, wide, at=(0, 0, 0), samples=64, pos=(0, -20, 0)):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.film_transparent = True; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.render.resolution_x, s.render.resolution_y = W, H; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .3
    # Metal is only as good as what it mirrors: an evening, with a warm strip near the ground and lamps on both sides.
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree; g = t.nodes.new('ShaderNodeTexGradient'); mp = t.nodes.new('ShaderNodeMapping'); co = t.nodes.new('ShaderNodeTexCoord'); r = t.nodes.new('ShaderNodeValToRGB'); mp.inputs['Rotation'].default_value = (0, math.radians(90), 0); mp.inputs['Location'].default_value = (.5, 0, 0); mp.inputs['Scale'].default_value = (.5, .5, .5)
    t.links.new(co.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], t.nodes['Background'].inputs[0]); e = r.color_ramp.elements; e[0].position = .0; e[0].color = (.07, .075, .14, 1); e[1].position = 1; e[1].color = (.05, .02, .03, 1)
    for p, c in ((.42, (.17, .17, .27, 1)), (.52, (.62, .34, .24, 1)), (.60, (.16, .07, .10, 1))): x = e.new(p); x.color = c
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = wide * max(1, H / W); o = bpy.data.objects.new('c', cam); P = Vector(at) + Vector(pos); o.location = P; o.rotation_euler = (Vector(at) - P).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o
    for loc, sx, sy, power, col in (((-6, -6, 3), 1.2, 7, 900, (1, .93, .84)), ((7, -4, 2), 1.0, 7, 520, (.55, .72, 1)), ((1.5, -9, 6), 4, 1.2, 420, (1, 1, 1)), ((-5, 4, -2), 1.5, 5, 500, (1, .45, .3))):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col; q = bpy.data.objects.new('l', l); q.location = Vector(at) + Vector(loc); q.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q)
def shoot(name): bpy.context.scene.render.filepath = TMP + name + '.png'; bpy.ops.render.render(write_still=True); return Image.open(TMP + name + '.png').convert('RGBA')
def lathe(profile, m, n=128, twist=None):
    """Turns a line of (radius, height) round the pole. `twist(angle, height)` scales the radius, for a drill."""
    pr = np.array(profile, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); R = pr[:, 0][:, None] * (twist(a[None], pr[:, 1][:, None]) if twist else 1); v = np.stack([R * np.cos(a), R * np.sin(a), np.broadcast_to(pr[:, 1][:, None], R.shape if twist else (len(pr), n))], -1) if twist else np.stack([pr[:, 0][:, None] * np.cos(a), pr[:, 0][:, None] * np.sin(a), np.repeat(pr[:, 1][:, None], n, 1)], -1)
    k = len(pr); f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)]; me = bpy.data.meshes.new('l'); me.from_pydata(v.reshape(-1, 3).tolist(), [], f); me.shade_smooth(); me.materials.append(m); o = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(o)
    e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = math.radians(38); return o
def ring(r, z0, z1, b=.05): return [(r - .4, z0), (r - b, z0), (r - b * .3, z0 + b * .3), (r, z0 + b), (r, z1 - b), (r - b * .3, z1 - b * .3), (r - b, z1), (r - .4, z1)]
def ball(r, z, a=-80, b=90): t = np.radians(np.linspace(a, b, 40)); return [(max(r * math.cos(x), 1e-4), z + r * math.sin(x)) for x in t]
CHROME = ((.86, .87, .93), .10); BRASS = ((.93, .69, .30), .18); STEEL = ((.70, .72, .80), .24)

def cap():
    # The glass is one unit in radius and ends at z = 0; the picture is 2.6 units wide.
    start(520, 460, 2.6, at=(0, 0, .95)); c, b = metal('c', *CHROME), metal('b', *BRASS)
    lathe(ring(1.14, -.20, .10), b); lathe(ring(1.02, .10, .24), c); lathe([(1.0, .24), (.97, .30), (.86, .42), (.70, .52), (.62, .60), (.60, .70)], c); lathe(ring(.74, .68, .84), b); lathe(ball(.52, 1.28), c); lathe([(.16, 1.72), (.17, 1.80), (.10, 1.90), (.02, 1.98)], b)
    im = shoot('cap'); im.save(OUT + 'pole-cap.webp', quality=84, method=6)
def bit():
    # Twelve pictures of the drill, half a turn in all: it has two cutting edges, so then it starts again.
    N, W, H = 12, 260, 320; strip = Image.new('RGBA', (W * N, H))
    for k in range(N):
        start(W, H, 2.6, at=(0, 0, -1.40), samples=40); b, c = metal('b', *BRASS), metal('s', *CHROME); turn = math.pi * k / N
        lathe(ring(1.14, -.10, .20), b); lathe(ring(.98, -.26, -.10), c)
        z = np.linspace(-.22, -2.92, 120); prof = [(max(.92 * (1 - ((-.22 - q) / 2.70) ** 1.55), .004), q) for q in z]
        o = lathe(prof, c, 220, twist=lambda a, h: 1 - .30 * np.clip(np.cos(2 * (a - h * 2.5 - turn)), 0, 1) ** .7 * np.clip((h + 2.9) * 3, .2, 1)); strip.paste(shoot('bit'), (W * k, 0))
    strip.save(OUT + 'pole-bit.webp', quality=78, method=6)

def flat(paths, depth, bevel, m, scale, origin):
    """Cuts an SVG outline out of a plate with rounded edges."""
    f = TMP + 'p.svg'; open(f, 'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">' + ''.join(f'<path fill-rule="evenodd" d="{d}"/>' for d in paths) + '</svg>'); old = set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=f); new = [o for o in bpy.data.objects if o not in old]
    unit = .000282222 # what the importer makes of a pixel
    e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
    for o in new:
        c = o.data; c.materials.clear(); c.materials.append(m); c.resolution_u = 24; c.extrude = depth * unit; c.bevel_depth = bevel * unit; c.bevel_resolution = 5; o.parent = e; o.location = (-origin[0] * unit, origin[1] * unit, 0)
    e.scale = (scale / unit,) * 3; return e
def finish(im, name, soften, wide):
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 4 else 0).getbbox()); p = 24; x = Image.new('RGBA', (im.width + 2 * p, im.height + 2 * p)); x.paste(im, (p, p)); a = np.asarray(x).astype('f4'); a[..., :3] *= a[..., 3:] / 255; x = Image.fromarray(a.astype('u1'), 'RGBA').filter(ImageFilter.GaussianBlur(soften)); a = np.asarray(x).astype('f4'); a[..., :3] /= np.maximum(a[..., 3:] / 255, 1e-3); x = Image.fromarray(a.clip(0, 255).astype('u1'), 'RGBA'); x = x.resize((wide, round(x.height * wide / x.width)), Image.LANCZOS); x.save(OUT + name + '.webp', quality=80, method=6); print(name, x.size, os.path.getsize(OUT + name + '.webp'))
def scissors():
    start(760, 900, 6.4, pos=(-6, -18, 5)); blade = 'M196 332 L214 40 Q222 14 232 44 L232 330 Z'; arm = 'M196 326h36l14 70q8 34-8 60l-26 6q-18-60-16-136z'; loop = 'M176 440c-40 0-62 32-62 74s26 78 62 78s58-34 58-76s-20-76-58-76zm-2 34c20 0 28 18 28 42s-10 42-28 42s-28-20-28-44s10-40 28-40z'
    c, b = metal('c', *CHROME), metal('b', *BRASS)
    for s in (1, -1):
        g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
        for d, m, dep, bev in ((blade, c, 3, 5), (arm, c, 4, 5), (loop, b, 5, 9)): q = flat([d], dep, bev, m, .0105, (214, 330)); q.parent = g
        g.rotation_euler = (math.radians(90), 0, 0); h = bpy.data.objects.new('h', None); bpy.context.collection.objects.link(h); g.parent = h; h.scale = (s, 1, 1); h.rotation_euler = (0, math.radians(20 * s), 0); h.location = (0, .07 * s, 0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.17, location=(0, -.16, 0)); o = bpy.context.object; o.scale = (1, .6, 1); o.data.shade_smooth(); o.data.materials.append(b)
    finish(shoot('scissors'), 'scissors', 2.2, 460)
def comb():
    start(420, 980, 3.0, pos=(-7, -18, 3)); teeth = ''.join(f'M56 {30 + k * 19.6}h92q6 0 6 5t-6 5h-92z' for k in range(30)); m = bpy.data.materials.new('t'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.24, .07, .02, 1); b.inputs['Roughness'].default_value = .16; b.inputs['Coat Weight'].default_value = 1; b.inputs['Transmission Weight'].default_value = .25
    e = flat(['M20 34Q20 10 46 10H62V630H46Q20 630 20 606Z', teeth], 4, 3, m, .0098, (85, 320)); e.rotation_euler = (math.radians(90), 0, 0); finish(shoot('comb'), 'comb', 2.2, 220)
def face():
    start(760, 900, 5.0, pos=(-5, -18, 3)); d = re.search(r"HEAD = '([^']+)'", LOGO)[1]; e = flat([d], 9, 6, metal('b', *BRASS), .0175, (128, 128)); e.rotation_euler = (math.radians(90), 0, 0); finish(shoot('face'), 'face', 2.2, 420)
# On the shelf
def stuff(name, col, rough, coat=.6, trans=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Transmission Weight'].default_value = trans; return m
def out(n): im = shoot('goods'); im.resize((360, 360), Image.LANCZOS).save(SRC + '/pictures/' + n + '.webp', quality=82, method=6)
def view(): start(480, 480, 3.4, at=(0, 0, 0), samples=48, pos=(-3, -18, 6))
def tin():
    view(); r, k, c = stuff('r', (.50, .035, .025), .25), metal('k', *BRASS), stuff('c', (.86, .76, .60), .45)
    lathe([(1e-4, -.75), (1.20, -.75), (1.26, -.69), (1.26, .02)], r); lathe([(1.265, -.50), (1.272, -.50), (1.272, -.18), (1.265, -.18)], c); lathe(ring(1.31, .02, .42, .06), k); lathe([(1.0, .42), (.95, .46), (.93, .44), (1e-4, .44)], k)
    d = re.search(r"HEAD = '([^']+)'", LOGO)[1]; e = flat([d], 3, 2, metal('b', *CHROME), .0050, (128, 128)); e.location = (0, 0, .46); out('tin')
def bottle():
    view(); g, k, c = stuff('g', (.03, .16, .36), .12, 1), metal('k', *CHROME), stuff('c', (.86, .76, .60), .5)
    lathe([(1e-4, -1.45), (.62, -1.45), (.70, -1.37), (.70, .45), (.62, .68), (.34, .84), (.30, .90), (.30, 1.0)], g); lathe([(.703, -1.02), (.712, -1.02), (.712, .10), (.703, .10)], c); lathe(ring(.36, 1.0, 1.10, .03) , k); lathe([(.20, 1.10), (.20, 1.30), (.34, 1.32), (.34, 1.44), (.30, 1.50), (1e-4, 1.50)], k); out('bottle')
def oil():
    view(); g, k, c = stuff('g', (.42, .14, .03), .06, 1, .35), stuff('k', (.02, .02, .03), .4, .2), stuff('c', (.90, .66, .22), .45)
    lathe([(1e-4, -1.35), (.64, -1.35), (.73, -1.26), (.73, .02), (.62, .24), (.30, .36), (.28, .5)], g); lathe([(.733, -1.0), (.742, -1.0), (.742, -.2), (.733, -.2)], c); lathe(ring(.36, .46, .86, .04), k); lathe([(.24, .86), (.27, 1.0), (.25, 1.28), (.14, 1.46), (1e-4, 1.48)], k); out('oil')
def pocket():
    view(); m = stuff('t', (.24, .07, .02), .16, 1, .25); teeth = ''.join(f'M56 {30 + k * 19.6}h92q6 0 6 5t-6 5h-92z' for k in range(30)); e = flat(['M20 34Q20 10 46 10H62V630H46Q20 630 20 606Z', teeth], 5, 4, m, .0046, (85, 320)); e.rotation_euler = (math.radians(74), 0, math.radians(0)); h = bpy.data.objects.new('h', None); bpy.context.collection.objects.link(h); e.parent = h; h.rotation_euler = (0, math.radians(52), 0); out('comb-pocket')
for w in which: globals()[w]()
