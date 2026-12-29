# Lights three clouds for src/sky/: a block of 3D noise shaped by round lobes, with sunlight followed through it step by step. Original artwork.
# Needs numpy and Pillow: python3 assets/clouds.py src/sky/
import numpy as np, sys, os
from multiprocessing import Pool
from PIL import Image
def band(rng, shape, size):
    """Noise with no grid in it: white noise with only the bumps of about one size (in cells) let through."""
    f = np.fft.rfftn(rng.standard_normal(shape, 'f4')); k = np.sqrt(sum(q.astype('f4') ** 2 for q in np.meshgrid(np.fft.fftfreq(shape[0]), np.fft.fftfreq(shape[1]), np.fft.rfftfreq(shape[2]), indexing='ij', sparse=True))) * size
    f *= np.exp(-(k - 1) ** 2 * 3.2); n = np.fft.irfftn(f, shape, axes=(0, 1, 2)).astype('f4'); return n / n.std()
def soft(m, r):
    for ax in (0, 1):
        m = np.moveaxis(m, ax, 0); c = np.pad(m, ((r + 1, r), (0, 0)), 'edge').cumsum(0, dtype='f8'); m = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, ax)
    return m
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cloud(job):
    name, seed, W, H, lobes, out = job; D = int(H * .62); rng = np.random.default_rng(seed); shape = (H, W, D)
    y, x, z = [a.astype('f4') for a in np.meshgrid(np.arange(H) / H, np.arange(W) / H, (np.arange(D) - D / 2) / H, indexing='ij', sparse=True)]
    warp = band(rng, shape, H * .7) * .028
    body = np.full(shape, -9, 'f4')
    for cx, cy, r in lobes: body = np.maximum(body, 1 - np.sqrt((x - cx * W / H + warp) ** 2 + (y - cy + warp * .7) ** 2 * 1.15 + z ** 2 * 1.2) / r)
    # Round billows with creases between them, each size sitting on the one before.
    n = sum(amp * (np.minimum(np.abs(band(rng, shape, H * size)), 2.2) - .8) for size, amp in ((.42, .16), (.21, .105), (.105, .055), (.052, .028), (.026, .013)))
    base = .80; flat = step(0, 1, (base + .06 - y - warp * 1.4) / .17)
    d = step(.0, .20, body * .9 + n) * flat
    # Two lights: the last of the sun, from below on the right, and the moon, from above on the left. Each cell is as bright as the cloud between it and the light lets it be.
    k = 15. / H
    def shine(rows, side):
        out = np.zeros(shape, 'f4'); T = np.zeros((W, D), 'f4')
        for n_, j in enumerate(rows):
            T = np.roll(np.roll(T, side, 0), -1, 1) if n_ % 2 else np.roll(T, side, 0)
            if n_ % 6 == 0: T = (T * 2 + np.roll(T, 1, 0) + np.roll(T, -1, 0)) / 4
            out[j] = np.exp(-T * .62) * .74 + np.exp(-T * .13) * .26; T = T * .994 + d[j] * k * 1.5
        return out
    moon = shine(range(H), 1); sun = shine(range(H - 1, -1, -1), -1)
    a = np.zeros((H, W), 'f4'); lit = np.zeros((H, W), 'f4'); pale = np.zeros((H, W), 'f4'); far = np.zeros((H, W), 'f4'); left = np.ones((H, W), 'f4')
    for q in range(D):
        o = 1 - np.exp(-d[:, :, q] * k * 3.4); w = left * o; lit += w * sun[:, :, q]; pale += w * moon[:, :, q]; left *= 1 - o; far += w * q
    a = 1 - left; s = soft(lit, 2) / np.maximum(soft(a, 2), 1e-4); u = pale / np.maximum(a, 1e-4)
    # The shape of the nearest side gives the shaded parts their folds back.
    q = soft(np.where(a > .05, far / np.maximum(a, 1e-4), D * .5), 8); dy, dx = np.gradient(q); m = np.sqrt(1 + dx * dx + dy * dy); above = np.clip((.4 + (.45 * dx + .75 * dy) * .8) / m, 0, 1); below = np.clip((.4 - (.5 * dx + .7 * dy) * .8) / m, 0, 1)
    warm = np.clip(np.clip(s * 1.15, 0, 1) ** .9 * .80 + below * .34 - .06, 0, 1)[..., None]; cool = np.clip(np.clip(u, 0, 1) ** 1.1 * .62 + above * .34 - .10, 0, 1)[..., None]; a = a * step(.2, .55, soft(a, 10))
    shade, ember, sunlit, moonlit = [np.array(c, 'f4') for c in PAL]
    rgb = shade + (ember - shade) * np.clip(warm * 1.9, 0, 1) + (sunlit - ember) * np.clip(warm * 2 - 1, 0, 1); rgb = 255 - (255 - rgb) * (1 - cool * moonlit / 255)
    al = step(.02, .93, a) * 255
    im = Image.fromarray(np.dstack([rgb, al]).clip(0, 255).astype('u1'), 'RGBA'); im = im.crop(im.getchannel('A').point(lambda p: 255 if p > 6 else 0).getbbox())
    im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS); im.save(out + name + '.webp', quality=76, alpha_quality=80, method=6); return name, im.size, os.path.getsize(out + name + '.webp')
# Evening: night blue in the shade, plum, then peach where the last sun reaches, and moonlight added on top.
PAL = ((30, 30, 70), (150, 74, 104), (255, 178, 128), (92, 104, 158)); SCALE = 2.4
if __name__ == '__main__':
    out = sys.argv[1]; seed = [int(x) for x in sys.argv[2:5]] or [12, 4, 33]
    jobs = [('cloud-1', seed[0], 560, 260, [(.15, .66, .15), (.27, .57, .22), (.40, .47, .27), (.53, .42, .30), (.66, .52, .26), (.78, .62, .19), (.87, .68, .12), (.5, .66, .26), (.36, .66, .23), (.64, .66, .24)], out),
            ('cloud-2', seed[1], 620, 210, [(.12, .67, .16), (.19, .63, .19), (.28, .58, .22), (.38, .63, .2), (.48, .53, .26), (.58, .45, .29), (.69, .56, .24), (.79, .63, .2), (.86, .67, .15), (.44, .7, .18), (.62, .68, .22)], out),
            ('cloud-3', seed[2], 400, 210, [(.17, .66, .15), (.30, .56, .22), (.44, .46, .27), (.58, .52, .25), (.71, .61, .2), (.83, .68, .13), (.5, .68, .2), (.35, .68, .18)], out)]
    with Pool(3) as p: [print(*r) for r in p.map(cloud, jobs)]
