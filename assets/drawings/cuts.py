"""What each cut is: how long the hair is where, which way it is combed, and how it holds together."""
from heads import *
import heads

FADE = {'': None, 'low': (-.14, .30), 'mid': (.06, .54), 'high': (.26, .80)}
def side_len(p, top, side, fade):
    """Length over the head: `top` above the crown line, `side` below it, and under a fade it runs out to skin."""
    z = p[:, 2] - .10 * np.clip(p[:, 1], -.5, 1); w = step(.52, .86, z + .06 * (np.abs(p[:, 0]) < .45)); L = side + (top - side) * w
    if fade: a, b = fade; t = np.clip((z - a) / (b + .16 - a), 0, 1); L = np.minimum(L, .004 + .05 * t ** 1.2 + L * step(.55, 1, t) ** 1.5); L = np.where(z < a, 0, L)
    return L
def vec(*v): a = np.array(v, float); return a / np.linalg.norm(a)

CUTS = {
  'fade':  dict(skin='tan', hair='black', top=.32, side=.09, face=dict(jaw=1.02), fade='mid', comb='forward', n=60000, beard='stub'),
  'quiff': dict(skin='light', hair='chestnut', top=.86, side=.10, fade='', face=dict(jaw=.95, nose=.95, lip=.9), comb='quiff', n=60000),
  'buzz':  dict(skin='brown', hair='black', top=.028, side=.024, fade='', face=dict(nose=1.12, lip=1.25), comb='out', n=150000, beard='stub'),
  'side':  dict(skin='light', hair='blond', top=.56, side=.10, fade='', face=dict(jaw=1.04, nose=1.08, lip=.85), comb='side', n=70000, beard='tash'),
  'curls': dict(skin='olive', hair='black', top=.52, side=.10, fade='mid', face=dict(jaw=.94, lip=1.1), comb='curl', n=34000),
  'beard': dict(skin='tan', hair='copper', top=.46, side=.12, fade='', face=dict(nose=1.1), comb='back', n=110000, beard='full'),
  'slick': dict(skin='olive', hair='black', top=.50, side=.11, fade='', face=dict(nose=1.14, jaw=.98), comb='slick', n=120000, beard='stub'),
  'bald':  dict(skin='light', hair='grey', top=0, side=0, fade='', comb='none', n=0, beard='full'),
  'crop':  dict(skin='tan', hair='ash', top=.36, side=.08, fade='mid', face=dict(jaw=.96, nose=.92), comb='crop', n=60000),
  'afro':  dict(skin='deep', hair='black', top=.85, side=.62, fade='', face=dict(nose=1.15, lip=1.3, jaw=.97), comb='afro', n=70000),
  'knot':  dict(skin='tan', hair='brown', top=1.3, side=.95, fade='', comb='knot', n=60000, beard='stub'),
  'full':  dict(skin='brown', hair='black', top=.07, side=.045, fade='low', face=dict(nose=1.14, lip=1.25), comb='wave', n=120000, beard='full'),
}

def hair_material(colour, wet=False):
    m = bpy.data.materials.new('hair'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); h = t.nodes.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'COLOR'
    h.inputs['Color'].default_value = (*srgb(colour), 1); h.inputs['Roughness'].default_value = .22 if wet else .34; h.inputs['Radial Roughness'].default_value = .5
    if 'Random Color' in h.inputs: h.inputs['Random Color'].default_value = .25
    if 'Random Roughness' in h.inputs: h.inputs['Random Roughness'].default_value = .2
    t.links.new(h.outputs[0], o.inputs[0]); return m

def build(spec, fade_override=None, wear='cape', seed=7, **face):
    heads.rng = np.random.default_rng(seed); r = heads.rng
    f = {'jaw': 1.0, 'neck': 1.0, 'open': 1.3, 'smile': .060, 'nose': 1.0, 'lip': 1.0, **spec.get('face', {}), **face}; heads.KEY = repr(f); heads.SDF = SDF = lambda q: head(q, f)
    ob, pts, tri = mesh('head', SDF, (-1.12, -1.12, -1.75), (1.12, 1.22, 1.28), .0165)
    p = pts; n = grad(SDF, p); hc, sc = srgb(HAIR[spec['hair']]), srgb(SKIN[spec['skin']]); x = np.abs(p[:, 0])
    # Skin is never one colour: warmer on nose, cheeks and ears, darker lips, a shadow where hair was cut close.
    warm = np.exp(-(((x - .40) / .20) ** 2 + ((p[:, 2] + .12) / .17) ** 2)) * (p[:, 1] < -.3) + np.exp(-((x / .15) ** 2 + ((p[:, 2] + .16) / .12) ** 2)) * (p[:, 1] < -.8) + step(.80, .90, x) * (np.abs(p[:, 2]) < .3)
    col = sc[None] * (1 + warm[:, None] * np.array([.10, -.16, -.16])); lips = np.exp(-((x / .265) ** 6 + ((p[:, 2] + .467 - f['smile'] * (x / .27) ** 2) / (.074 * np.sqrt(np.clip(1.08 - (x / .27) ** 2, .02, 1)))) ** 4)) * (p[:, 1] < -.70); lip = sc * np.array([.92, .55, .52]); col = col + (lip - col) * (lips * .62)[:, None]
    fd = FADE[spec['fade'] if fade_override is None else fade_override]; inside = hairline(p) + .03 * noise3(p, 6, 3)[:, 0] * .5
    z = p[:, 2] - .10 * np.clip(p[:, 1], -.5, 1); under = step(-.02, .05, inside) * (1 if spec['comb'] != 'none' else .22)
    if fd: under = under * step(fd[0] - .05, fd[1], z)
    b = spec.get('beard'); ub = step(-.07, .15, beardline(p) + .03 * noise3(p, 7, 9)[:, 0]) * (.55 if b == 'full' else .46 if b == 'stub' else 0)
    if b == 'full': ub = np.maximum(ub, step(-.005, .02, beardline(p)) * .55)
    dark = np.clip(np.maximum(under * .84, ub), 0, .86)[:, None]; col = col * (1 - dark) + (hc * .8 + sc * .14) * dark; paint(ob, col)
    m, bs, t = mat('skin', Roughness=.46, Subsurface_Weight=.22, Subsurface_Scale=.10); bs.inputs['Subsurface Radius'].default_value = (1, .32, .16); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; t.links.new(a.outputs[0], bs.inputs['Base Color'])
    nz = t.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 55; nz.inputs['Detail'].default_value = 5; bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .07; bu.inputs['Distance'].default_value = .02; t.links.new(nz.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], bs.inputs['Normal']); ob.data.materials.append(m)
    eyes(spec); heads.KEY = wear; body(wear)
    hm = hair_material(HAIR[spec['hair']], spec['comb'] == 'slick')
    if spec['n']: scalp(spec, fd, pts, tri, hm)
    brows(pts, tri, hm)
    if b: beard(b, pts, tri, hm)

def scalp(spec, fd, pts, tri, hm):
    r = heads.rng; comb = spec['comb']; edge = .035
    keep = lambda q: step(0, edge, hairline(q) + .02 * noise3(q, 9, 5)[:, 0]) * (q[:, 2] > -.75)
    def make(n, lengths, floor=.003):
        q = roots(pts, tri, n, keep); L = lengths(q) * (1 + r.normal(size=n) * .10); ok = L > floor; q, L = q[ok], np.clip(L[ok], .006, 3); nn = grad(heads.SDF, q); return q, nn, L
    side, top = spec['side'], spec['top']; lengths = lambda q: side_len(q, top, side, fd)
    q, nn, L = make(spec['n'], lengths, .55 * spec['side'] if fd else .003); x, y, z = q.T; N = len(q); one = np.ones(N); low = step(.75, .35, z)[:, None]; down = np.array([0, .35, -1.0]); ends = noise3(q, 3.2, 11)
    bend, lift, kw, rad = .5 * one, .55 * one, {}, .0034
    if comb == 'forward': d = np.stack([ends[:, 0] * .3, -one, .15 * one], 1); kw = dict(clump=.65, clumps=650, rough=.05); lift = .5 * one
    elif comb == 'crop': d = np.stack([ends[:, 0] * .55, -one, -.05 + .5 * ends[:, 1]], 1); kw = dict(clump=.85, clumps=330, rough=.05); lift = .62 * one; bend = .9 * one
    elif comb == 'quiff':
        f_ = step(.35, -.75, y); d = np.stack([-.15 + ends[:, 0] * .2, .75 - .85 * f_, .25 + .9 * f_], 1); lift = .35 + .4 * f_; bend = 1.5 * one; L = L * (.5 + .40 * f_); kw = dict(clump=.7, clumps=420, rough=.03, m=14, tip=np.stack([-.35 + ends[:, 0] * .3, 1.0 * one, -.15 + .25 * f_], 1))
    elif comb == 'side':
        part = x > .36; d = np.stack([np.where(part, .9, -1.0) + ends[:, 0] * .10, .45 * one, .10 * one], 1); lift = np.where(part, .15, .50); L = np.where(part, L * .45, L * (1.0 + .25 * step(.4, -.7, y))); bend = 1.6 * one; kw = dict(clump=.55, clumps=500, rough=.012, m=14, tip=np.stack([np.where(part, .3, -.45), .6 * one, -.75 * one], 1))
    elif comb in ('back', 'slick'):
        d = np.stack([x * .35 + ends[:, 0] * (.10 if comb == 'back' else .03), one, -.05 * one], 1); fall = np.stack([x * .2, .7 * one, -.9 * one], 1); lift = (.46 if comb == 'back' else .16) * one; bend = (1.0 if comb == 'back' else 1.8) * one; L = L * step(1.25, .1, y) ** .5 + .02; kw = dict(clump=.5, clumps=700 if comb == 'back' else 520, rough=.02 if comb == 'back' else .006, tip=fall)
    elif comb == 'curl': d = nn + ends * .5; lift = .9 * one; bend = .3 * one; kw = dict(clump=.93, clumps=420, wave=.060, wave_f=3.1, m=30, rough=.03); L = L * 1.0
    elif comb == 'afro': d = nn; lift = one; bend = .1 * one; kw = dict(clump=.35, clumps=5000, wave=.018, wave_f=9, m=34, rough=.03); c = q - np.array([0, .12, .42]); u = c / np.linalg.norm(c, axis=1, keepdims=True); L = np.clip(1.34 - np.linalg.norm(c, axis=1) + 0 * z, .1, .75) * step(-.05, .25, hairline(q)) + .05; d = u * .7 + nn * .3; low = low * 0; rad = .0026
    elif comb == 'knot':
        k = np.array([0, .60, 1.00]); d = k - q; d /= np.linalg.norm(d, axis=1, keepdims=True); L = np.linalg.norm(k - q, axis=1) * 1.05; lift = .10 * one; bend = 2.2 * one; kw = dict(clump=.45, clumps=300, rough=.004, m=16); low = low * 0; spec = {**spec}
    elif comb in ('out', 'wave'): d = nn * .6 + np.stack([ends[:, 0] * .4, -.6 * one, ends[:, 1] * .3], 1); lift = .75 * one; kw = dict(m=4, rough=.05); rad = .0030
    if comb not in ('knot', 'afro', 'curl', 'out'): d = d * (1 - low) + down * low; lift = lift * (1 - low[:, 0] * .55)
    if comb == 'curl': d = d * (1 - low * .6) + down * low * .6
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6); strands('hair', grow(q, nn, L, d, bend, lift, **kw), rad, hm)
    if comb not in ('out', 'afro', 'knot', 'wave'): # close-cut sides need many more, finer hairs than the top
        q, nn, L = make(130000, lambda q: np.where(side_len(q, top, side, fd) < side * 1.25, side_len(q, side, side, fd), 0)); d = np.tile(down, (len(q), 1)) + noise3(q, 4, 2) * .12; d /= np.linalg.norm(d, axis=1, keepdims=True); strands('sides', grow(q, nn, L, d, .9 * np.ones(len(q)), .30 * np.ones(len(q)), m=5, rough=.05), .0026, hm)
    if comb == 'knot':
        c = np.array([0, .62, 1.17]); n = 16000; u = r.normal(size=(n, 3)); u /= np.linalg.norm(u, axis=1, keepdims=True); t = np.linspace(0, 1, 26); ax = np.array([.25, .3, 1.0]); ax /= np.linalg.norm(ax); rr = .27 * (.86 + .16 * r.random(n)); a = np.cross(u, ax); a /= np.linalg.norm(a, axis=1, keepdims=True); ang = t[None] * 2.6 + 0; tilt = r.normal(size=n) * .15; a = a + ax * tilt[:, None]; a /= np.linalg.norm(a, axis=1, keepdims=True)
        path = c + (u[:, None] * np.cos(ang)[..., None] + a[:, None] * np.sin(ang)[..., None]) * rr[:, None, None] * np.array([1.05, 1.05, .82]); strands('bun', path, .0034, hm)

def brows(pts, tri, hm):
    curve = lambda x: .318 + .040 * np.sin(np.clip((x - .10) / .42, 0, 1) * 3.3 + .1)
    def keep(q): x = np.abs(q[:, 0]); w = np.interp(x, [.10, .16, .36, .52], [.024, .030, .023, .006]); return ((x > .10) & (x < .50) & (q[:, 1] < -.45)) * np.clip(1 - np.abs(q[:, 2] - curve(x)) / w, 0, 1) ** .6
    q = roots(pts, tri, 2600, keep); nn = grad(heads.SDF, q); s = np.sign(q[:, 0]); d = np.stack([s, .35 * np.ones(len(q)), np.interp(np.abs(q[:, 0]), [.10, .25, .5], [.35, .10, -.40])], 1); d /= np.linalg.norm(d, axis=1, keepdims=True); strands('brows', grow(q, nn, .085 * (1 + .25 * heads.rng.normal(size=len(q))), d, 1.2 * np.ones(len(q)), .22 * np.ones(len(q)), m=6), .0040, hm)

def beard(kind, pts, tri, hm):
    r = heads.rng
    if kind == 'tash': keep = lambda q: (np.abs(q[:, 0]) < .24) * (q[:, 1] < -.6) * (q[:, 2] < np.interp(np.abs(q[:, 0]), [0, .1, .24], [-.345, -.34, -.40])) * (q[:, 2] > np.interp(np.abs(q[:, 0]), [0, .12, .24], [-.415, -.42, -.46])); n, L0 = 14000, .075
    else: keep = lambda q: step(*((-.03, .13) if kind == 'stub' else (0, .025)), beardline(q) + .015 * noise3(q, 7, 9)[:, 0]); n, L0 = (60000, .016) if kind == 'stub' else (62000, .20)
    q = roots(pts, tri, n, keep); nn = grad(heads.SDF, q); s = np.sign(q[:, 0]); ax = np.abs(q[:, 0]); up = (q[:, 2] > -.45) & (ax < .24)
    d = np.stack([s * np.where(up, .9, .10), np.where(up, -.05, -.18), np.where(up, -.55, -1.0)], 1); d /= np.linalg.norm(d, axis=1, keepdims=True)
    L = np.full(len(q), L0)
    if kind == 'full': L = L0 * np.interp(q[:, 2], [-1, -.85, -.6, -.3, 0, .15], [1.25, 1.35, .95, .62, .26, .10]) * np.where(up, .72, 1)
    L = np.clip(L * (1 + .2 * r.normal(size=len(q))), .004, 1); one = np.ones(len(q))
    strands('beard', grow(q, nn, L, d, .8 * one, .42 * one, m=4 if kind == 'stub' else 12, **({} if kind == 'stub' else dict(clump=.45 if kind == 'full' else .2, clumps=2600, wave=.010 if kind == 'full' else 0, wave_f=5, rough=.05))), .0026 if kind == 'stub' else .0033, hm)

def eyes(spec):
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=48, radius=EYE_R, location=(s * EYE[0], EYE[1], EYE[2])); o = bpy.context.object; o.data.shade_smooth(); v = np.array([x.co[:] for x in o.data.vertices]); look = np.array([.50 - s * .03, -1, .03]); look /= np.linalg.norm(look); a = np.degrees(np.arccos(np.clip(v @ look / EYE_R, -1, 1)))
        iris = srgb({'light': '#4f7f9a', 'tan': '#6a4a26', 'olive': '#4e3318', 'brown': '#3b2413', 'deep': '#2c1a0e'}[spec['skin']]); w = np.array([.82, .80, .78]); c = np.where((a < 27)[:, None], iris * (.55 + .9 * np.clip(a / 27, 0, 1))[:, None], w); c = np.where((a < 12)[:, None], .004, c); c = np.where(((a > 24.5) & (a < 28))[:, None], iris * .3, c); paint(o, c)
        m, b, t = mat('eye', Roughness=.08, Coat_Weight=1.0, Coat_Roughness=.02); n = t.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'col'; t.links.new(n.outputs[0], b.inputs['Base Color']); o.data.materials.append(m)
        sub = o.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 1

def body(wear):
    colours = {'cape': '#14162a', 'red': '#b32a17', 'white': '#e9e4da', 'navy': '#1f2a52', 'cream': '#e6d3ae', 'green': '#24483d', 'black': '#121218', 'wine': '#5b1a28', 'blue': '#4a83b5', 'gold': '#c08a2a'}
    def shirt(q):
        m = q.copy(); m[..., 0] = np.abs(m[..., 0]); d = smin(cap(m, (0, .22, -1.72), (1.06, .30, -2.02), .50, .36), ell(m, (0, .12, -2.35), (1.25, .66, .75)), .35); d = smin(d, cap(q, (0, .20, -1.2), (0, .23, -1.7), .53, .66), .22)
        folds = .018 * np.sin(m[..., 0] * 13 + 5 * q[..., 2]) * step(-1.55, -2.1, q[..., 2]) if wear == 'cape' else .006 * np.sin(m[..., 0] * 9 + 7 * q[..., 2]); d = d + folds
        return smax(smax(d, -cap(q, (0, .13, -.9), (0, .24, -1.62), .485, .505), .02), (q[..., 2] - (-1.30 + (.17 if wear == 'cape' else .08) * q[..., 1])), .03)
    o, _, _ = mesh('wear', shirt, (-1.6, -.85, -2.6), (1.6, 1.1, -1.0), .022); m, b, t = mat('cloth', Roughness=.62 if wear == 'cape' else .88, Sheen_Weight=.35, Sheen_Roughness=.4); b.inputs['Base Color'].default_value = (*srgb(colours[wear]), 1); o.data.materials.append(m)
    if wear == 'cape': # the paper strip a barber puts round the neck
        c = lambda q: smax(smax(cap(q, (0, .15, -1.0), (0, .23, -1.6), .530, .55), -cap(q, (0, .15, -1.0), (0, .23, -1.6), .498, .518), .01), np.abs(q[..., 2] + 1.235 - .17 * q[..., 1]) - .075, .02)
        o, _, _ = mesh('strip', c, (-.8, -.7, -1.6), (.8, .95, -.9), .014); m, b, t = mat('paper', Roughness=.7); b.inputs['Base Color'].default_value = (.85, .82, .76, 1); o.data.materials.append(m)

def light(loc, size, power, colour, at=(0, 0, 0)):
    from mathutils import Vector
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = colour; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)

def render(out, W, H, samples, turn=38, frame=(0, .05, .02), wide=3.25, up=.10):
    from mathutils import Vector
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 8; c.transparent_max_bounces = 8; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = W, H; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .25
    s.cycles_curves.shape = 'RIBBONS'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.20, .21, .30, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .45
    a = math.radians(turn); at = Vector(frame); d = 9.0; pos = at + Vector((math.sin(a) * d, -math.cos(a) * d, up * d)); cam = bpy.data.cameras.new('c'); cam.lens = 100; cam.sensor_width = 36; cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2 * math.atan(wide / 2 / d); o = bpy.data.objects.new('c', cam); o.location = pos; o.rotation_euler = (at - pos).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o
    R = lambda ang, dist, z: (math.sin(a + ang) * dist, -math.cos(a + ang) * dist, z) # round the camera, so the light is the same whatever the turn
    light(R(-.75, 5.0, 3.2), 2.6, 420, (1, .90, .78)); light(R(.9, 5.5, .6), 3.5, 90, (.80, .86, 1)); light(R(2.45, 4.2, 1.8), 1.4, 420, (.40, .66, 1)); light(R(-2.35, 4.2, 1.4), 1.4, 380, (1, .30, .18)); light(R(0, 3.5, 5.0), 2, 120, (1, .95, .88))
    s.render.filepath = out; bpy.ops.render.render(write_still=True)

def clean(): bpy.ops.wm.read_factory_settings(use_empty=True)
