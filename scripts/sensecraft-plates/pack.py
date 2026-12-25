# Packs the three Blender passes into one sheet of three panels: boughs, trunk, snow.
# Each panel is grey light with its own cover, so the page can tint it without reading pixels.
import sys, os, numpy as np
from PIL import Image, ImageFilter
d = sys.argv[1]; dst = sys.argv[2]
L = np.asarray(Image.open(d + '/_light.png').convert('RGBA')).astype(float); S = np.asarray(Image.open(d + '/_snow.png').convert('RGBA')).astype(float); T = np.asarray(Image.open(d + '/_trunk.png').convert('RGBA')).astype(float)
a = L[..., 3] / 255; lum = L[..., :3].mean(-1)
rng = np.random.default_rng(3); n = np.asarray(Image.fromarray((rng.random(lum.shape) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3))).astype(float) - 128
q = np.clip(lum + n * 0.55, 0, 255); steps = 6; q = np.round(q / 255 * (steps - 1)) / (steps - 1) * 255   # a few flat values, like laid paint
q = np.asarray(Image.fromarray(q.astype('uint8')).filter(ImageFilter.GaussianBlur(0.7))).astype(float) * 0.8 + lum * 0.2
tm = T[..., 0] / 255 * (T[..., 3] / 255); sn = S[..., 0] / 255 * (S[..., 3] / 255)
def panel(v, cover): return np.dstack([v, v, v, cover * 255]).clip(0, 255).astype('uint8')
snowv = 150 + 105 * (q / 255)
sheet = np.hstack([panel(q, a * (1 - tm)), panel(q, a * tm), np.dstack([snowv * 0.96, snowv * 0.98, snowv, sn * a * 255]).clip(0, 255).astype('uint8')])
Image.fromarray(sheet, 'RGBA').save(dst, quality=90, alpha_quality=95, method=6); print('sheet', sheet.shape, os.path.getsize(dst), 'bytes', 'lit mean', round(q[a > 0.5].mean()), 'bbox', Image.fromarray((a * 255).astype('uint8')).getbbox())
