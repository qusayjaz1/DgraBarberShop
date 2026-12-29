"""Draws the haircut pictures: one head, modelled as a distance field, and hair grown on it strand by strand.
A fade is what it is in the chair: the same hair, cut shorter and shorter towards the ear."""
import bpy, numpy as np, sys, math, os, tempfile
from skimage.measure import marching_cubes

# x: his left, y: to the back (the face looks to -y), z: up. One unit is about half a head.
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(p, c, r): q = (p - np.array(c)) / np.array(r); k = np.linalg.norm(q, axis=-1); g = np.linalg.norm(q / np.array(r), axis=-1); return k * (k - 1) / np.maximum(g, 1e-6)
def cap(p, a, b, ra, rb): a, b = np.array(a, float), np.array(b, float); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

EYE = np.array([.292, -.70, .085]); EYE_R = .165
def head(p, f):
    m = p.copy(); m[..., 0] = np.abs(m[..., 0]) # both halves are the same
    d = ell(m, (0, .13, .36), (.80, .95, .80))
    d = smin(d, ell(m, (0, -.15, -.27), (.60 * f['jaw'], .64, .60)), .28)
    d = smin(d, cap(m, (.28 * f['jaw'], -.34, -.62), (0, -.60, -.76), .19, .185), .20) # jaw line to chin
    d = smin(d, ell(m, (.40, -.44, -.14), (.27, .28, .24)), .18) # cheek bone
    d = smin(d, cap(m, (.12, -.74, .285), (.46, -.60, .30), .085, .07), .13) # brow
    d = smax(d, -ell(m, (.30, -.93, .07), (.18, .16, .125)), .15) # eye socket
    N = f['nose']; n = smin(cap(m, (0, -.755, .24), (0, -.90 - .065 * N, -.145), .052 * N, .090 * N), ell(m, (.092 * N, -.90, -.170), (.072 * N, .095, .066)), .06)
    d = smin(d, n, .085)
    d = smax(d, -ell(m, (.058, -.945, -.243), (.034, .05, .028)), .03) # nostril
    d = smin(d, ell(m, (0, -.66, -.44), (.33, .165, .20)), .12) # the mouth stands a little forward
    # Lips are pushed out of the skin and the line between them pressed in, so they follow the face whatever its shape.
    x, z = m[..., 0], m[..., 2]; u = x / .27; full = np.clip(1 - u * u, 0, 1); mid = -.462 + f['smile'] * np.clip(u, 0, 1.2) ** 2; g = lambda c, w: np.exp(-((z - c) / w) ** 2)
    lips = f['lip'] * (.030 * full ** .6 * g(mid + .036, .030) * (1 - .25 * np.exp(-(x / .03) ** 2)) + .042 * full ** .7 * g(mid - .046, .036)) - .034 * step(1.18, .95, u) * g(mid, .015) - .022 * np.exp(-(((x - .295) / .035) ** 2 + ((z - mid) / .05) ** 2)) - .012 * np.exp(-(x / .10) ** 2) * g(-.60, .035)
    d = d - lips * (p[..., 1] < -.35)
    d = smax(d, -cap(m, (0, -.90, -.34), (0, -.89, -.39), .018, .024), .04) # groove under the nose
    # eyelids: a shell round the eye with a slit
    q = m - EYE; r = np.linalg.norm(q, axis=-1); shell = np.abs(r - EYE_R - .008) - .012
    up, lo = q[..., 2] - (.056 - 2.0 * (q[..., 0] + .008) ** 2) * f['open'], -q[..., 2] - (.064 - 1.9 * q[..., 0] ** 2) * f['open']
    d = smin(d, smax(shell, -np.maximum(-smax(up, q[..., 1] + .02, .01), -9), .012), .022) if False else smin(d, np.maximum(shell, np.minimum(np.maximum(-up, q[..., 1] - .1), np.maximum(-lo, q[..., 1] - .1))), .046)
    # ear: a leaning disc with a hollow and a rim
    e = m - np.array([.80, .15, -.02]); c, s = math.cos(.42), math.sin(.42); ex = e[..., 0] * c - e[..., 1] * s; ey = e[..., 0] * s + e[..., 1] * c; ez = e[..., 2] + .18 * ey
    e = np.stack([ex, ey + .0, ez], -1)
    ear = smin(ell(e, (0, .02, .06), (.065, .165, .19)), ell(e, (.0, -.045, -.15), (.055, .085, .095)), .07)
    ear = smax(ear, -ell(e, (.075, -.005, .045), (.06, .105, .125)), .035)
    ear = smin(ear, ell(e, (.03, .03, .02), (.022, .05, .085)), .03)
    d = smin(d, ear, .045)
    d = smin(d, cap(p, (0, .16, -.62), (0, .26, -1.75), .42 * f['neck'], .47 * f['neck']), .16)
    d = smin(d, cap(m, (.30, .06, -.75), (.07, -.24, -1.42), .10, .07), .14) # neck muscle
    d = smin(d, ell(m, (0, -.36, -1.02), (.07, .09, .09)), .10)
    return d

def mesh(name, fn, lo, hi, step_):
    import hashlib, inspect; key = os.path.join(tempfile.gettempdir(), f'fadeline-{name}-') + hashlib.md5((inspect.getsource(sys.modules['heads']) + inspect.getsource(sys.modules['cuts']).split('def body')[1] * (name != 'head') + repr((lo, hi, step_, KEY))).encode()).hexdigest()[:12] + '.npz'
    if os.path.exists(key): c = np.load(key); return link(name, c['p'], c['t'])
    ax = [np.arange(a, b, step_, dtype=np.float32) for a, b in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    v = np.concatenate([fn(part) for part in np.array_split(g, 16)]); pts, tri, _, _ = marching_cubes(v, 0, spacing=(step_,) * 3); pts += np.array(lo)
    np.savez(key, p=pts, t=tri); return link(name, pts, tri)
def link(name, pts, tri):
    me = bpy.data.meshes.new(name); me.from_pydata(pts.tolist(), [], tri[:, ::-1].tolist()); me.shade_smooth(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob, pts, tri
def grad(fn, p, e=.004): n = np.stack([fn(p + np.eye(3)[k] * e) - fn(p - np.eye(3)[k] * e) for k in range(3)], -1); return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)

def srgb(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def paint(ob, col): a = ob.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
def mat(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for key, v in k.items(): b.inputs[key.replace('_', ' ')].default_value = v
    return m, b, m.node_tree

SKIN = {'light': '#eab999', 'tan': '#d59a72', 'olive': '#b97e55', 'brown': '#83502f', 'deep': '#573320'}
HAIR = {'black': '#1c1512', 'brown': '#3a2114', 'chestnut': '#5a2c16', 'blond': '#a8763a', 'copper': '#8a3514', 'ash': '#4d3c2c', 'grey': '#77736f'}

KEY = ''
rng = np.random.default_rng(7)
def roots(pts, tri, n, keep):
    """Points spread evenly over the skin, where `keep` says how likely hair grows there."""
    a, b, c = pts[tri[:, 0]], pts[tri[:, 1]], pts[tri[:, 2]]; area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * keep((a + b + c) / 3)
    k = rng.choice(len(tri), n, p=area / area.sum()); u, v = rng.random((2, n)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
    return a[k] + (b[k] - a[k]) * u[:, None] + (c[k] - a[k]) * v[:, None]

def strands(name, path, radius, material):
    """path: strands by points by xyz"""
    n, m = path.shape[:2]; cu = bpy.data.hair_curves.new(name); cu.add_curves([m] * n); cu.position_data.foreach_set('vector', path.astype(np.float32).ravel())
    t = np.linspace(0, 1, m); r = (np.asarray(radius).reshape(-1, 1) * (1 - .75 * t ** 2)).repeat(1, 0); r = np.broadcast_to(r, (n, m)).astype(np.float32)
    a = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT'); a.data.foreach_set('value', r.ravel()); cu.materials.append(material)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); return ob

def noise3(p, f, seed):
    """Smooth random vectors: neighbours lean the same way, which is what makes locks."""
    r = np.random.default_rng(seed); out = np.zeros_like(p)
    for _ in range(5): k = r.normal(size=(3, 3)) * f; ph = r.random(3) * 6.28; out += np.sin(p @ k.T + ph)
    return out / 2.2

def hairline(p):
    """How far inside the hair a point is; below zero is face or neck."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    front = np.where(y < -.20, z - (.605 - .02 * np.clip(x / .5, 0, 1) ** 2), 9) # forehead
    temple = np.where((y >= -.20) | (x > .5), z - np.interp(y, [-.60, -.50, -.40, -.30, -.22, -.14, -.02, .03, .14, .30, .60, 1.2], [.605, .56, .36, .24, .02, -.17, -.17, .14, .25, .02, -.42, -.52]), 9)
    return np.minimum(front, temple)
def beardline(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = np.interp(x, [0, .10, .20, .30, .42, .55, .64, .75], [-.34, -.335, -.36, -.40, -.33, -.18, .02, .16]); side = np.interp(z, [-.9, -.6, -.3, 0, .2], [-.02, .02, -.02, -.05, -.08])
    low = z - np.interp(y, [-.7, -.4, -.1, .1], [-1.0, -.98, -.82, -.60]); mouth = np.hypot(x / .19, (z + .478) / .085) - 1; soul = np.hypot((x - .125) / .055, (z + .60) / .045) * .05 - .05
    return np.minimum.reduce([(top - z) * 1.0, (side - y) * 1.0, low, mouth * .1, soul])

def grow(p, nrm, L, dirs, bend, lift, tip=None, m=10, wave=0, wave_f=9, clump=0, clumps=400, seed=1, rough=.02):
    """Hair starts along the skin's normal and bends to its combed direction. `lift` keeps it off the head."""
    n = len(p); t = np.linspace(0, 1, m)[None, :, None]; tang = dirs - (dirs * nrm).sum(1, keepdims=True) * nrm; tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-6)
    d0 = nrm * lift[:, None] + tang * (1 - lift[:, None]); d0 /= np.linalg.norm(d0, axis=1, keepdims=True)
    path = np.zeros((n, m, 3)); path[:, 0] = p - nrm * np.minimum(.012, L * .15)[:, None]; dt = L / (m - 1); d = d0.copy()
    for k in range(1, m):
        to = dirs if tip is None else dirs + (tip - dirs) * step(.15, .85, k / m)
        d = d + bend[:, None] * (to - d) / m * 2.2; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
        q = path[:, k - 1] + d * dt[:, None]
        inside = SDF(q) ; push = np.clip(.02 + .05 * k / m - inside, 0, None) * (L > .08); q = q + grad(SDF, q) * push[:, None]; path[:, k] = q
    if clump:
        c = rng.choice(n, min(clumps, n), replace=False); from scipy.spatial import cKDTree; _, i = cKDTree(p[c]).query(p); i = c[i]
        pull = (clump * t[0, :, 0] ** 1.2)[None, :, None]; path = path + (path[i] - path) * pull
        if wave: ph = rng.random(n)[i] * 6.28
    elif wave: ph = rng.random(n) * 6.28
    if wave:
        a = np.cross(nrm, [0, 0, 1.0]); a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-6); b = np.cross(nrm, a); s = np.linspace(0, 1, m)[None] * L[:, None] * wave_f * 6.28 + ph[:, None]; amp = wave * np.clip(np.linspace(0, 3, m), 0, 1)[None]
        path = path + a[:, None] * (np.sin(s) * amp)[..., None] + b[:, None] * (np.cos(s) * amp)[..., None]
    return path + rng.normal(size=path.shape) * rough * t ** 1.5 * L[:, None, None]
