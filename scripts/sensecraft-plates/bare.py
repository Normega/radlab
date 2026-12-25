# Bare winter tree plates: every limb grows from the one before it. Snow lies along the tops.
# Run: python3 bare.py <outdir>   then pack.py <outdir> bare.webp 576 648
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix
import common
out = sys.argv[-1]
VARIANTS = [dict(seed=5, spread=0.6, kids=3, depth=4), dict(seed=18, spread=0.45, kids=3, depth=4), dict(seed=41, spread=0.8, kids=3, depth=4)]
for i, v in enumerate(VARIANTS):
    sc = common.new_scene(); rnd = random.Random(v['seed']); bm = bmesh.new()
    def limb(a, b, r0, r1):
        d = b - a; res = bmesh.ops.create_cone(bm, cap_ends=False, segments=7, radius1=r0, radius2=r1, depth=d.length); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for vt in res['verts']: vt.co = q @ (vt.co + Vector((0, 0, d.length / 2))) + a
    def grow(a, d, ln, r, depth):
        b = a + d.normalized() * ln; limb(a, b, r, r * 0.7)
        if depth == 0: return
        n = v['kids'] if depth > 1 else 2
        for j in range(n):   # children fan out around the parent, mostly across the picture so the shape reads
            turn = (j - (n - 1) / 2) / max(1, (n - 1) / 2) * v['spread'] * rnd.uniform(0.75, 1.25) + rnd.uniform(-.12, .12)
            nd = Matrix.Rotation(turn, 3, Vector((0, 1, 0))) @ d; nd = Matrix.Rotation(rnd.uniform(-.5, .5), 3, Vector((0, 0, 1))) @ nd
            nd = (nd + Vector((0, 0, 0.25))).normalized()          # limbs reach up
            grow(b, nd, ln * rnd.uniform(0.62, 0.78), r * 0.7, depth - 1)
    grow(Vector((0, 0, 0)), Vector((rnd.uniform(-.05, .05), 0, 1)), 3.4, 0.4, v['depth'])
    xs = [vt.co.x for vt in bm.verts]; top = max(vt.co.z for vt in bm.verts); s = min(10.0 / top, 4.5 / max(abs(min(xs)), abs(max(xs))))
    tree = common.mesh_obj(sc, 'tree', bm); tree.scale = (s, s, s)
    M = common.stage(sc, 576, 648, top=(0.42, 0.75, 3.0))
    common.shot(sc, out, f'_light{i}.png', [(tree, M['grey'])], 64); common.shot(sc, out, f'_snow{i}.png', [(tree, M['top'])], 12); print('RENDER_OK', i, flush=True)
