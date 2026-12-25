# Broadleaf plates (oak, maple, apple, blossom and the plain tree). The crown is built like the
# pine's boughs: many leaf pads lying on a dome, each tilted out and down, so every pad has a lit
# top and a shaded underside and the crown reads in layers.
# Run: python3 broadleaf.py <outdir>   then pack.py <outdir> broadleaf.webp 576 648 round
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
import common
out = sys.argv[-1]
VARIANTS = [dict(seed=3, rx=4.0, rz=3.0, cz=6.2, n=46),      # round and full
            dict(seed=14, rx=3.2, rz=3.9, cz=5.9, n=44),     # tall oval
            dict(seed=29, rx=4.6, rz=2.5, cz=6.3, n=50)]     # wide and spreading
for i, v in enumerate(VARIANTS):
    sc = common.new_scene(); rnd = random.Random(v['seed'])
    bm = bmesh.new(); fork = Vector((rnd.uniform(-.15, .15), 0, 3.0)); common.tube(bm, (0, 0, 0), fork, 0.5, 0.34)
    for j in range(5): a = j / 5 * 6.28 + rnd.random(); common.tube(bm, fork, (math.cos(a) * v['rx'] * 0.5, math.sin(a) * v['rx'] * 0.3, v['cz'] - 0.4 + rnd.uniform(-.4, .4)), 0.26, 0.1)
    trunk = common.mesh_obj(sc, 'trunk', bm)
    bm = bmesh.new(); common.ball(bm, (0, 0, v['cz']), (v['rx'] * 0.86, v['rx'] * 0.7, v['rz'] * 0.84), 3, 0.12, v['seed'])   # a core, so no sky shows through the middle
    for j in range(v['n']):
        # pads spread over the dome: golden-angle turns, from the top down past the widest point
        f = (j + 0.5) / v['n']; el = math.asin(1 - 1.35 * f); az = j * 2.39996 + rnd.uniform(-.2, .2)
        n = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
        c = Vector((n.x * v['rx'], n.y * v['rx'] * 0.8, v['cz'] + n.z * v['rz'])) * 1.0; r = rnd.uniform(1.05, 1.5)
        verts = common.ball(bm, (0, 0, 0), (r, r, r * 0.42), 3, 0.26, j * 1.3 + v['seed'])
        tilt = (Vector((n.x, n.y, 0)).normalized() * 0.55 + Vector((0, 0, 1))).normalized() if abs(n.z) < 0.98 else Vector((0, 0, 1))   # each pad faces up and a little outward
        q = tilt.to_track_quat('Z', 'Y').to_matrix()
        for vt in verts: vt.co = q @ vt.co + c - Vector((0, 0, 0.25 * (1 - n.z)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); canopy = common.mesh_obj(sc, 'canopy', bm); common.fit([canopy], width=9.2); s0 = canopy.scale[0]; common.fit([trunk, canopy], height=10.0); s1 = min(s0, canopy.scale[0]); trunk.scale = canopy.scale = (s1, s1, s1)
    M = common.stage(sc, 576, 648)
    common.shot(sc, out, f'_light{i}.png', [(trunk, M['grey']), (canopy, M['grey'])], 64); common.shot(sc, out, f'_trunk{i}.png', [(trunk, M['white']), (canopy, M['black'])], 12); print('RENDER_OK', i, flush=True)
