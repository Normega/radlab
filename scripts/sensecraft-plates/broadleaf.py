# Broadleaf plates (oak, maple, apple, blossom and the plain tree): a lumpy canopy on a forked trunk.
# Run: python3 broadleaf.py <outdir>   then pack.py <outdir> broadleaf.webp 576 648
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, noise
import common
out = sys.argv[-1]
VARIANTS = [dict(seed=3, rx=4.3, rz=3.3, cz=5.9, n=28),      # round and full
            dict(seed=14, rx=3.4, rz=4.2, cz=6.0, n=26),     # tall oval
            dict(seed=29, rx=5.2, rz=2.7, cz=5.8, n=30)]     # wide and spreading
def limb(bm, a, b, r0, r1, seg=8):
    d = b - a; res = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=d.length); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for v in res['verts']: v.co = q @ (v.co + Vector((0, 0, d.length / 2))) + a
for i, v in enumerate(VARIANTS):
    sc = common.new_scene(); rnd = random.Random(v['seed'])
    bm = bmesh.new(); fork = Vector((rnd.uniform(-.15, .15), 0, 3.0)); limb(bm, Vector((0, 0, 0)), fork, 0.5, 0.34)
    for j in range(4): a = j / 4 * 6.28 + rnd.random(); limb(bm, fork, Vector((math.cos(a) * v['rx'] * 0.45, math.sin(a) * v['rx'] * 0.3, v['cz'] - 0.6 + rnd.uniform(-.4, .4))), 0.26, 0.1)
    trunk = common.mesh_obj(sc, 'trunk', bm)
    bm = bmesh.new()
    for j in range(v['n']):   # clumps of leaves, each a lumpy ball, packed into the crown
        while True:
            p = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if p.length <= 1: break
        c = Vector((p.x * v['rx'] * 0.7, p.y * v['rx'] * 0.5, v['cz'] + p.z * v['rz'] * 0.66 + 0.5 * (1 - abs(p.x)))); r = rnd.uniform(1.15, 1.8) * (1 - 0.3 * p.length)
        res = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
        for vt in res['verts']:
            n = vt.co.normalized(); k = 1 + 0.16 * noise.noise(n * 2.2 + Vector((j * 7.1, 0, 0))) + 0.1 * noise.noise(n * 7 + Vector((0, j * 3.3, 0)))
            vt.co = c + Vector((n.x * r * k, n.y * r * k, n.z * r * k * 0.86))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    top = max(vt.co.z for vt in bm.verts); s = 10.0 / top   # the tree stands exactly 10 tall
    canopy = common.mesh_obj(sc, 'canopy', bm)
    for ob in (trunk, canopy): ob.scale = (s, s, s)
    M = common.stage(sc, 576, 648)
    common.shot(sc, out, f'_light{i}.png', [(trunk, M['grey']), (canopy, M['grey'])], 64); common.shot(sc, out, f'_trunk{i}.png', [(trunk, M['white']), (canopy, M['black'])], 12); print('RENDER_OK', i, flush=True)
