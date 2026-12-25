# Finishes the Blender passes as paint and packs them: one row per variant, three panels per row
# (boughs, trunk, snow), each grey light with its own cover so the page can tint without reading pixels.
# Run: python3 pack.py <passes dir> <out.webp>
import sys, os, numpy as np
from PIL import Image, ImageFilter
d, dst = sys.argv[1], sys.argv[2]; W, Hh = 432, 648
def load(n): return np.asarray(Image.open(f'{d}/{n}').convert('RGBA')).astype(float)
def blur(a, r): return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)
def box(a, r):   # a plain box mean, by running sums
    r = int(round(r)); p = np.pad(a, r, mode='edge'); c = np.cumsum(np.cumsum(p, 0), 1); c = np.pad(c, ((1, 0), (1, 0))); n = 2 * r + 1
    return (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)
def kuwahara(a, r):   # each pixel takes the mean of its calmest neighbouring quarter: flat dabs with crisp edges, like laid paint
    m, m2 = box(a, r / 2), box(a * a, r / 2); var = m2 - m * m; s = int(round(r / 2)) + 1; best = None; bv = None
    for dy in (-s, s):
        for dx in (-s, s):
            mm, vv = np.roll(m, (dy, dx), (0, 1)), np.roll(var, (dy, dx), (0, 1))
            if best is None: best, bv = mm.copy(), vv.copy()
            else: k = vv < bv; best[k] = mm[k]; bv[k] = vv[k]
    return best
def noise(shape, r, seed): return blur(np.random.default_rng(seed).random(shape) * 255, r) - 127.5
def strokes(shape, seed):   # short dabs running down and outward, lighter and darker
    rng = np.random.default_rng(seed); im = Image.new('L', (shape[1], shape[0]), 128)
    from PIL import ImageDraw
    dr = ImageDraw.Draw(im)
    for _ in range(2600):
        x, y = rng.random() * shape[1], rng.random() * shape[0]; side = 1 if x > shape[1] / 2 else -1; a = 0.9 + rng.normal() * 0.35; l = 10 + rng.random() * 22
        dr.line([(x, y), (x + side * np.cos(a) * l, y + np.sin(a) * l)], fill=int(128 + rng.normal() * 34), width=int(4 + rng.random() * 6))
    return blur(np.asarray(im).astype(float), 1.2) - 128
rows = []; i = 0
while os.path.exists(f'{d}/_light{i}.png'):
    L, S, T = load(f'_light{i}.png'), load(f'_snow{i}.png'), load(f'_trunk{i}.png'); a = L[..., 3]; lum = L[..., :3].mean(-1)
    lum = np.where(a > 250, lum, blur(lum * (a > 250), 4) / np.maximum(blur(255.0 * (a > 250), 4) / 255, 0.02))   # carry the inside light out to the edge, so no dark rim
    p = kuwahara(lum, 9); p = kuwahara(p, 5)
    p = p + strokes(p.shape, 10 + i) * 0.46 + noise(p.shape, 5, 20 + i) * 0.22      # visible dabs
    p = np.clip((p - 165) * 1.55 + 150, 0, 255)                                      # a little more punch between light and shade
    # a brushed outline: the edge wanders in and out, and breaks up
    e = blur(a, 2.2) + noise(a.shape, 4, 30 + i) * 0.9 + noise(a.shape, 1.3, 40 + i) * 0.55; cover = np.clip((e - 120) * 9, 0, 255)
    tm = blur(T[..., 0] * T[..., 3] / 255, 1.5) / 255; sn = kuwahara(S[..., 0] * S[..., 3] / 255, 7); sn = np.clip((sn + noise(sn.shape, 3, 50 + i) * 0.5 - 96) * 5, 0, 255) / 255
    def panel(rgb, cov): im = Image.fromarray(np.dstack([*rgb, cov]).clip(0, 255).astype('uint8'), 'RGBA').resize((W, Hh), Image.LANCZOS); return np.asarray(im)
    snowv = 168 + 87 * (p / 255)
    rows.append(np.hstack([panel([p, p, p], cover * (1 - tm)), panel([p, p, p], cover * tm), panel([snowv * 0.95, snowv * 0.98, snowv], cover * sn)])); i += 1
sheet = np.vstack(rows); Image.fromarray(sheet, 'RGBA').save(dst, quality=88, alpha_quality=92, method=6); print('sheet', sheet.shape, os.path.getsize(dst), 'bytes')
# a preview, tinted as the page would
g, tr, bgc = np.array([52, 98, 70.]), np.array([96, 74, 58.]), np.array([196, 210, 226.]); prev = []
for r in rows:
    for snowk in (0, 0.85):
        acc = np.ones((Hh, W, 3)) * bgc
        for j, col in ((0, g * 1.38), (1, tr * 1.38), (2, None)):
            pn = r[:, j * W:(j + 1) * W].astype(float); al = pn[..., 3:] / 255 * (snowk if j == 2 else 1); c = pn[..., :3] if col is None else np.clip(pn[..., :3] / 255 * col, 0, 255); acc = c * al + acc * (1 - al)
        prev.append(acc)
Image.fromarray(np.hstack(prev).astype('uint8')).resize((W * 6 * 2 // 3, Hh * 2 // 3)).save(os.path.dirname(dst) + '/_preview.png')
