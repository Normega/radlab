# Finishes Blender passes as paint and packs them into one sheet: a row per variant, and per row
# a panel for the body, then one for the trunk (if _trunkN.png exists), then one for what lies on
# top, snow or moss (if _snowN.png exists). Every panel is grey light with its own cover, so the
# page can tint each without reading pixels.
# Run: python3 pack.py <passes dir> <out.webp> <panel width> <panel height> [stroke: down|round|flat|thin] [rawtop]
import sys, os, numpy as np
from PIL import Image, ImageFilter, ImageDraw
d, dst, W, Hh = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); mode = sys.argv[5] if len(sys.argv) > 5 else 'down'; raw = len(sys.argv) > 6 and sys.argv[6] == 'rawtop'   # rawtop: keep fine marks (birch bark) as rendered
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
def strokes(shape, seed):   # short dabs, lighter and darker: down and outward for boughs, curling for leaves, level for stone
    rng = np.random.default_rng(seed); im = Image.new('L', (shape[1], shape[0]), 128); dr = ImageDraw.Draw(im)
    for _ in range(int(2600 * shape[1] / 864)):
        x, y = rng.random() * shape[1], rng.random() * shape[0]; side = 1 if x > shape[1] / 2 else -1
        a = 0.9 + rng.normal() * 0.35 if mode == 'down' else rng.random() * 6.28 if mode == 'round' else rng.normal() * 0.3; l = (10 + rng.random() * 22) * (0.7 if mode == 'round' else 1)
        dr.line([(x, y), (x + side * np.cos(a) * l, y + np.sin(a) * l)], fill=int(128 + rng.normal() * 34), width=int(4 + rng.random() * 6))
    return blur(np.asarray(im).astype(float), 1.2) - 128
rows = []; i = 0
while os.path.exists(f'{d}/_light{i}.png'):
    L = load(f'_light{i}.png'); a = L[..., 3]; lum = L[..., :3].mean(-1); thin = mode == 'thin'
    lum = np.where(a > 250, lum, blur(lum * (a > 250), 4) / np.maximum(blur(255.0 * (a > 250), 4) / 255, 0.02))   # carry the inside light out to the edge, so no dark rim
    p = kuwahara(kuwahara(lum, 5 if thin else 9), 3 if thin else 5)
    p = p + strokes(p.shape, 10 + i) * (0.2 if thin else 0.46) + noise(p.shape, 5, 20 + i) * 0.22
    p = np.clip((p - 165) * 1.55 + 150, 0, 255)                                      # more punch between light and shade
    # a brushed outline: the edge wanders in and out, and breaks up (thin limbs keep their line)
    e = blur(a, 1.0 if thin else 2.2) + noise(a.shape, 4, 30 + i) * (0.3 if thin else 0.9) + noise(a.shape, 1.3, 40 + i) * (0.2 if thin else 0.55); cover = np.clip((e - (100 if thin else 120)) * 9, 0, 255)
    def panel(cov): return np.asarray(Image.fromarray(np.dstack([p, p, p, cov]).clip(0, 255).astype('uint8'), 'RGBA').resize((W, Hh), Image.LANCZOS))
    tm = 0
    if os.path.exists(f'{d}/_trunk{i}.png'): T = load(f'_trunk{i}.png'); tm = blur(T[..., 0] * T[..., 3] / 255, 1.5) / 255
    ps = [panel(cover * (1 - tm))]
    if os.path.exists(f'{d}/_trunk{i}.png'): ps.append(panel(cover * tm))
    if os.path.exists(f'{d}/_snow{i}.png'):
        S = load(f'_snow{i}.png'); sn = S[..., 0] * S[..., 3] / 255; sn = sn if thin or raw else kuwahara(sn, 7); sn = np.clip((sn + noise(sn.shape, 3, 50 + i) * 0.5 - 96) * 5, 0, 255) / 255; ps.append(panel(cover * sn))
    rows.append(np.hstack(ps)); i += 1
sheet = np.vstack(rows); Image.fromarray(sheet, 'RGBA').save(dst, quality=88, alpha_quality=92, method=6); print(os.path.basename(dst), sheet.shape, os.path.getsize(dst), 'bytes', 'panels', len(ps))
Image.fromarray(sheet, 'RGBA').save(os.path.splitext(dst)[0] + '_check.png')   # not shipped: for looking at
