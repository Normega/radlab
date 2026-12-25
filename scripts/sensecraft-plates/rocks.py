# Rock plates: two crags, two tors (stacked granite), two boulders. The top pass marks where snow or moss lies.
# Run: python3 rocks.py <outdir>   then pack.py <outdir> rocks.webp 432 432
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, noise
import common
out = sys.argv[-1]
def lump(bm, centre, size, sub, rough, seed, floor=True):
    res = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    for vt in res['verts']:
        n = vt.co.normalized(); k = 1 + rough * noise.noise(n * 1.7 + Vector((seed * 3.1, seed, 0))) + rough * 0.4 * noise.noise(n * 4.5 + Vector((0, seed * 2.3, 0)))
        p = Vector((n.x * size[0] * k, n.y * size[1] * k, n.z * size[2] * k)) + centre
        if floor and p.z < 0: p.z = 0
        vt.co = p
def crag(rnd, bm):   # an angular outcrop leaning to a peak
    lump(bm, Vector((0, 0, 2.6)), (3.1, 2.4, 5.4), 2, 0.5, rnd.random() * 9); lump(bm, Vector((rnd.choice([-2.2, 2.2]), 0.2, 1.2)), (2.0, 1.8, 3.0), 2, 0.5, rnd.random() * 9)
    for vt in bm.verts: vt.co.x += (vt.co.z / 8) ** 2 * rnd.uniform(-0.6, 0.6)
def tor(rnd, bm):    # weathered slabs, stacked
    z = 0; w = 4.3
    for j in range(rnd.choice([3, 4])):
        hgt = rnd.uniform(1.5, 2.2) * (1 - j * 0.12); lump(bm, Vector((rnd.uniform(-.5, .5), 0, z + hgt * 0.5)), (w, w * 0.8, hgt * 0.62), 3, 0.16, rnd.random() * 9, floor=(j == 0)); z += hgt * 0.92; w *= rnd.uniform(0.7, 0.85)
def boulder(rnd, bm): lump(bm, Vector((0, 0, 2.6)), (4.3, 3.6, 3.3), 3, 0.24, rnd.random() * 9); lump(bm, Vector((rnd.choice([-3.2, 3.0]), -0.8, 0.9)), (1.6, 1.4, 1.3), 3, 0.24, rnd.random() * 9)
KINDS = [(crag, 2, False), (crag, 9, False), (tor, 4, True), (tor, 23, True), (boulder, 6, True), (boulder, 31, True)]
for i, (fn, seed, smooth) in enumerate(KINDS):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new(); fn(rnd, bm); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    xs = [vt.co.x for vt in bm.verts]; zs = [vt.co.z for vt in bm.verts]; cx = (min(xs) + max(xs)) / 2; s = min(9.8 / max(zs), 10.0 / (max(xs) - min(xs)))
    for vt in bm.verts: vt.co.x -= cx
    rock = common.mesh_obj(sc, 'rock', bm, smooth=smooth); rock.scale = (s, s, s)
    M = common.stage(sc, 432, 432, top=(0.62, 0.9, 1.1))
    common.shot(sc, out, f'_light{i}.png', [(rock, M['grey'])], 64); common.shot(sc, out, f'_snow{i}.png', [(rock, M['top'])], 12); print('RENDER_OK', i, flush=True)
