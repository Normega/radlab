# The rest of the plate set: birch, palm, acacia, cactus (and prickly pear), bush, hoodoo, wall, flower, props.
# Run: python3 more.py <kind> <outdir>   then pack.py (see README for sizes)
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix
import common
kind, out = sys.argv[-2], sys.argv[-1]
def render(i, sc, w, h, parts, top=(0.86, 1.0, 1.6), scale=10.8):
    """parts: {'body': obj, 'trunk': obj or None, 'top': obj or None, 'topmode': 'normal'|'object'}"""
    M = common.stage(sc, w, h, top=top, scale=scale); obs = [o for o in (parts.get('body'), parts.get('trunk'), parts.get('marks'), parts.get('extra')) if o]   # extra: lit like the rest, never in a mask
    common.shot(sc, out, f'_light{i}.png', [(o, M['grey']) for o in obs], 64)
    if parts.get('trunk'): common.shot(sc, out, f'_trunk{i}.png', [(o, M['white'] if o is parts['trunk'] or o is parts.get('marks') else M['black']) for o in obs], 12)
    if parts.get('marks'): common.shot(sc, out, f'_snow{i}.png', [(o, M['white'] if o is parts['marks'] else M['black']) for o in obs], 12)
    elif parts.get('snow'): common.shot(sc, out, f'_snow{i}.png', [(o, M['top'] if o is parts['body'] else M['black']) for o in obs], 12)
    print('RENDER_OK', kind, i, flush=True)
def birch(i, seed, bare):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new(); pts = [Vector((math.sin(z * 0.5 + seed) * 0.12, 0, z)) for z in [0, 2, 4, 6, 8, 9.3]]
    for a, b, j in zip(pts, pts[1:], range(9)): common.tube(bm, a, b, 0.21 - j * 0.03, 0.21 - (j + 1) * 0.03)
    for j in range(7 if bare else 5):   # side limbs: thin, rising
        z = 4.2 + j * 0.75 + rnd.uniform(-.2, .2); sd = 1 if j % 2 else -1; a = Vector((math.sin(z * 0.5 + seed) * 0.12, 0, z)); b = a + Vector((sd * rnd.uniform(1.2, 2.0) * (1 - (z - 4) / 9), rnd.uniform(-.4, .4), rnd.uniform(0.9, 1.5)))
        common.tube(bm, a, b, 0.07, 0.03)
        if bare: common.tube(bm, b, b + Vector((sd * 0.5, 0, 0.8)), 0.03, 0.015); common.tube(bm, a + (b - a) * 0.55, a + (b - a) * 0.55 + Vector((-sd * 0.2, 0, 0.9)), 0.03, 0.015)
    trunk = common.mesh_obj(sc, 'trunk', bm)
    bm = bmesh.new()
    for j in range(5):   # the dark bands on the bark
        z = 1.0 + j * 1.45 + rnd.uniform(-.3, .3); res = bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.24 - z * 0.018, radius2=0.24 - z * 0.018, depth=0.16)
        for v in res['verts']: v.co += Vector((math.sin(z * 0.5 + seed) * 0.12 + rnd.choice([-.1, .1]), -0.05, z))
    marks = common.mesh_obj(sc, 'marks', bm)
    bm = bmesh.new()
    if bare: common.ball(bm, (0, 0, -5), (0.01, 0.01, 0.01))   # nothing to see: the leaf panel stays empty
    else:
        for j in range(46):   # an airy crown: many small sprays hanging from the limbs, with sky between them
            z = rnd.uniform(4.6, 9.8); w = 2.1 * math.sin((z - 4.0) / 6.0 * 3.1) ** 0.7 + 0.25; common.ball(bm, (rnd.uniform(-w, w), rnd.uniform(-1, 1), z), (rnd.uniform(.38, .62), 0.5, rnd.uniform(.3, .5)), 3, 0.3, j * 1.7 + seed)
    body = common.mesh_obj(sc, 'leaves', bm); common.fit([trunk, marks] + ([] if bare else [body]), height=10.0, width=7.0)
    if bare: body.scale = trunk.scale
    render(i, sc, 432, 648, dict(body=body, trunk=trunk, marks=marks))
def palm(i, seed, lean):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new(); N = 12; crown = Vector((lean, 0, 8.2))
    P = lambda u: Vector((lean * u * u, 0, 8.2 * u))
    for j in range(N): common.tube(bm, P(j / N), P((j + 1) / N), 0.3 - j * 0.012, 0.3 - (j + 1) * 0.012 + 0.03, seg=9)   # each segment flares a little: ringed bark
    trunk = common.mesh_obj(sc, 'trunk', bm); bm = bmesh.new(); F = 11
    for j in range(F):   # fronds arc out from the crown and droop, with a toothed edge
        az = j / F * 6.2832 + rnd.uniform(-.2, .2); L = rnd.uniform(3.6, 4.6); rise = rnd.uniform(0.2, 1.5); droop = rnd.uniform(1.6, 2.6)
        res = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
        for vt in res['verts']:
            x, y, z = vt.co; u = (x + 1) / 2; wd = 0.62 * max(0.0, math.sin(min(0.99, max(0.02, u)) * 3.1416)) ** 0.6 * (0.72 + 0.28 * abs(math.sin(u * 34)))
            px = u * L; py = y * wd; pz = z * 0.07 + rise * u - droop * u * u - abs(y) * wd * 0.5      # leaflets hang from the midrib
            ca, sa = math.cos(az), math.sin(az); vt.co = crown + Vector((px * ca - py * sa, (px * sa + py * ca) * 0.8, pz))
    common.ball(bm, crown, (0.42, 0.42, 0.5), 2, 0.1, seed)
    body = common.mesh_obj(sc, 'fronds', bm); common.fit([trunk, body], height=10.0, width=9.2); render(i, sc, 576, 648, dict(body=body, trunk=trunk))
def acacia(i, seed):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new(); fork = Vector((0.35, 0, 4.6)); common.tube(bm, (0, 0, 0), fork, 0.36, 0.24)
    for j in range(5): a = j / 5 * 6.28 + rnd.random(); common.tube(bm, fork, (math.cos(a) * rnd.uniform(1.6, 3.2), math.sin(a) * 1.2, rnd.uniform(7.5, 7.9)), 0.16, 0.07)
    trunk = common.mesh_obj(sc, 'trunk', bm); bm = bmesh.new()
    for j in range(16):   # a flat-topped umbrella of leaf pads
        x = rnd.uniform(-4.2, 4.2); common.ball(bm, (x, rnd.uniform(-1.6, 1.6), 7.7 + 0.55 * (1 - (x / 4.4) ** 2) + rnd.uniform(-.15, .15)), (rnd.uniform(1.1, 1.7), 1.2, rnd.uniform(.5, .72)), 3, 0.26, j * 2.1 + seed)
    body = common.mesh_obj(sc, 'crown', bm); common.fit([trunk, body], height=8.6, width=9.3); render(i, sc, 576, 648, dict(body=body, trunk=trunk))
def cactus(i, seed, arms):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new()
    def column(base, height, r):   # a ribbed, round-topped column
        res = bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=1.0)
        for vt in res['verts']:
            x, y, z = vt.co; th = math.atan2(y, x); rib = 1 + 0.09 * math.cos(th * 12)   # the top is a dome, the rest a straight shaft
            if z > 0: vt.co = Vector(base) + Vector((x * r * rib, y * r * rib, height + z * r))
            else: vt.co = Vector(base) + Vector((math.cos(th) * r * rib, math.sin(th) * r * rib, height * (1 + z)))
    column((0, 0, 0), 9.3, 0.62)
    for sd, z, up in arms:
        ax = sd * 1.75; res = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=0.46)   # the elbow
        for vt in res['verts']: vt.co = Vector((vt.co.x * 2.2 + sd * 0.9, vt.co.y, vt.co.z + z))
        column((ax, 0, z - 0.1), up, 0.44)
    body = common.mesh_obj(sc, 'cactus', bm); common.fit([body], height=10.0); render(i, sc, 432, 648, dict(body=body))
def bush(i, seed, n, hgt):
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new()
    for j in range(n): x = (j / (n - 1) - 0.5) * 6.4 + rnd.uniform(-.4, .4); r = rnd.uniform(1.7, 2.4); common.ball(bm, (x, rnd.uniform(-1, 1), r * 0.78 + hgt * (1 - (x / 3.6) ** 2)), (r, r, r * 0.86), 4, 0.24, j * 1.9 + seed, floor=True)
    body = common.mesh_obj(sc, 'bush', bm); common.fit([body], width=9.8); render(i, sc, 432, 432, dict(body=body, snow=True), top=(0.66, 0.92, 1.3))
def pear(i, seed):   # prickly pear: flat pads growing from one another
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new()
    for cx, cz, r, tilt in [(0, 2.3, 2.4, 0.1), (-1.5, 5.0, 1.8, -0.45), (1.4, 5.3, 1.7, 0.4), (-2.1, 7.5, 1.3, -0.3), (2.3, 2.6, 1.3, 1.0), (1.9, 7.6, 1.1, 0.3)]:
        vs = common.ball(bm, (0, 0, 0), (r * 0.8, 0.34, r), 3, 0.08, seed + cx); m = Matrix.Rotation(tilt, 3, Vector((0, 1, 0))) @ Matrix.Rotation(rnd.uniform(-.5, .5), 3, Vector((0, 0, 1)))
        for vt in vs: vt.co = m @ vt.co + Vector((cx, 0, cz))
    body = common.mesh_obj(sc, 'pear', bm); common.fit([body], height=10.0, width=6.6); render(i, sc, 432, 648, dict(body=body))
def hoodoo(i, seed):   # a banded column of soft rock under a harder, darker cap
    sc = common.new_scene(); rnd = random.Random(seed); bm = bmesh.new(); z = 0; r = 1.75
    for j in range(6): hgt = rnd.uniform(1.2, 1.7); common.ball(bm, (rnd.uniform(-.12, .12), 0, z + hgt * 0.5), (r, r, hgt * 0.62), 3, 0.14, seed + j * 2.3, floor=(j == 0)); z += hgt * 0.9; r *= rnd.uniform(0.82, 0.93) if j % 2 else rnd.uniform(0.95, 1.06)
    body = common.mesh_obj(sc, 'column', bm); bm = bmesh.new(); common.ball(bm, (rnd.uniform(-.15, .15), 0, z + 0.25), (r * 1.75, r * 1.6, 0.6), 3, 0.2, seed + 40)
    cap = common.mesh_obj(sc, 'cap', bm); common.fit([body, cap], height=10.0); render(i, sc, 432, 648, dict(body=body, trunk=cap))
def wall(i, seed):   # a run of dry-stone wall: three courses of fitted stones, snow lying on the top one only
    sc = common.new_scene(); rnd = random.Random(seed); lower, upper = bmesh.new(), bmesh.new()
    bmesh.ops.create_cube(lower, size=1.0)
    for vt in lower.verts: vt.co = Vector((vt.co.x * 19.0, vt.co.y * 0.8 + 0.5, (vt.co.z + 0.5) * 3.6))   # a dark heart, so no sky shows between stones
    for course in range(3):
        bm = upper if course == 2 else lower; x = -10.0 + (0.9 if course % 2 else 0)
        while x < 9.2:
            wd = rnd.uniform(2.0, 3.4); common.ball(bm, (x + wd / 2, rnd.uniform(-.15, .15), 0.8 + course * 1.25), (wd * 0.6, 1.0, rnd.uniform(0.8, 0.92)), 2, 0.12, seed + x * 1.3 + course * 9, floor=(course == 0)); x += wd * 0.9
    low = common.mesh_obj(sc, 'courses', lower, smooth=False); top = common.mesh_obj(sc, 'coping', upper, smooth=False)
    common.fit([low, top], width=20.0); render(i, sc, 864, 216, dict(body=top, extra=low, snow=True), top=(0.6, 0.9, 1.2), scale=5.4)
def placed(bm, centre, radii, m, sub=3, rough=0.06, seed=0.0):   # a ball, turned by matrix m about the origin, then moved to centre
    vs = common.ball(bm, (0, 0, 0), radii, sub, rough, seed)
    for vt in vs: vt.co = m @ vt.co + Vector(centre)
def stem(bm, top, lean, leaves=2, r=0.17):   # a slightly bowed stalk with leaves low on it
    pts = [Vector((lean * (1 - (j / 5) ** 0.7), 0, top * j / 5)) for j in range(6)]
    for a, b in zip(pts, pts[1:]): common.tube(bm, a, b, r, r * 0.9)
    for j in range(leaves): sd = 1 if j % 2 else -1; z = top * (0.22 + j * 0.16); placed(bm, (lean * 0.6 + sd * 0.95, 0, z + 0.55), (1.15, 0.1, 0.36), Matrix.Rotation(-sd * 0.6, 3, Vector((0, 1, 0))), 2, 0.04, j)
def flower(i, form):   # petals, then stalk, then centre: three layers the page tints apart, so one sheet makes every colour
    sc = common.new_scene(); pet, stk, mid = bmesh.new(), bmesh.new(), bmesh.new(); face = Matrix.Rotation(math.radians(-22), 3, Vector((1, 0, 0)))   # the face tips up a little, so petals catch light
    if form in ('star', 'daisy'):
        n, pr = (5, (1.0, 0.16, 0.78)) if form == 'star' else (11, (0.95, 0.12, 0.3)); hz = 7.7; stem(stk, hz - 0.3, 0.5)
        for j in range(n):
            a = j * 6.2832 / n + 0.3; vs = common.ball(pet, (0, 0, 0), pr, 2, 0.05, j + i * 7); spin = Matrix.Rotation(a, 3, Vector((0, 1, 0)))
            for vt in vs: vt.co = face @ (spin @ (vt.co + Vector((1.3, 0, 0)))) + Vector((0, 0, hz))
        placed(mid, (0, -0.22, hz + 0.08), (0.62, 0.36, 0.62), face, 2, 0.04, 3)
    elif form == 'cup':
        hz = 8.3; stem(stk, hz - 1.0, -0.5)
        for j in range(5):
            a = j * 6.2832 / 5 + 0.2; vs = common.ball(pet, (0, 0, 0), (0.78, 0.2, 1.5), 2, 0.05, j); lean = Matrix.Rotation(0.3, 3, Vector((0, 1, 0))); spin = Matrix.Rotation(a, 3, Vector((0, 0, 1)))
            for vt in vs: vt.co = spin @ (lean @ vt.co + Vector((0.62, 0, 0))) + Vector((0, 0, hz))
        placed(mid, (0, 0, hz + 1.05), (0.4, 0.4, 0.5), Matrix.Identity(3), 2, 0.04, 3)
    else:   # a lavender spike: whorls of buds up the top of a bare stalk
        stem(stk, 6.0, 0.3, leaves=0, r=0.13)
        for j in range(11): z = 5.2 + j * 0.44; r = 0.62 * (1 - j / 16); placed(pet, ((0.2 if j % 2 else -0.2), (-0.15 if j % 3 else 0.15), z), (r, r, 0.42), Matrix.Identity(3), 2, 0.1, j)
        placed(mid, (0, 0, 10.0), (0.2, 0.2, 0.25), Matrix.Identity(3), 1, 0, 0)
    body = common.mesh_obj(sc, 'petals', pet); trunk = common.mesh_obj(sc, 'stalk', stk); marks = common.mesh_obj(sc, 'centre', mid)
    common.fit([body, trunk, marks], height=10.0, width=6.2); render(i, sc, 432, 648, dict(body=body, trunk=trunk, marks=marks))
def boxm(bm, lo, hi):   # a plain box between two corners
    res = bmesh.ops.create_cube(bm, size=1.0)
    for vt in res['verts']: vt.co = Vector(((vt.co.x + 0.5) * (hi[0] - lo[0]) + lo[0], (vt.co.y + 0.5) * (hi[1] - lo[1]) + lo[1], (vt.co.z + 0.5) * (hi[2] - lo[2]) + lo[2]))
    return res['verts']
def turn(obs, deg):   # stand a prop at an angle, so two sides show
    m = Matrix.Rotation(math.radians(deg), 3, Vector((0, 0, 1)))
    for o in obs:
        for vt in o.data.vertices: vt.co = m @ vt.co
def skep(i):   # a straw beehive: coiled rings narrowing to a knob, every other ring darker, a dark door at the foot
    sc = common.new_scene(); a, b, d = bmesh.new(), bmesh.new(), bmesh.new()
    for j in range(6): r = 4.3 * (1 - (j / 6) ** 1.6 * 0.72); common.ball(b if j % 2 else a, (0, 0, 0.85 + j * 1.3), (r, r, 0.86), 3, 0.03, j, floor=(j == 0))
    common.ball(a, (0, 0, 8.4), (0.8, 0.8, 0.75), 2, 0.05, 9); common.ball(d, (0, -4.25, 0.75), (0.8, 0.35, 0.62), 2, 0.02, 4)
    body = common.mesh_obj(sc, 'straw', a); trunk = common.mesh_obj(sc, 'bands', b); marks = common.mesh_obj(sc, 'door', d)
    common.fit([body, trunk, marks], height=9.4, width=9.4); render(i, sc, 432, 432, dict(body=body, trunk=trunk, marks=marks))
def cabin(i):   # a small house stood at an angle: walls and chimney, a gabled roof, two windows
    sc = common.new_scene(); wl, rf, wn = bmesh.new(), bmesh.new(), bmesh.new(); boxm(wl, (-3.6, -2.6, 0), (3.6, 2.6, 4.4)); boxm(wl, (1.6, 0.2, 5.0), (2.5, 1.1, 8.6))
    vs = [rf.verts.new(p) for p in [(-4.3, -3.3, 4.2), (4.3, -3.3, 4.2), (4.3, 3.3, 4.2), (-4.3, 3.3, 4.2), (-4.3, 0, 7.9), (4.3, 0, 7.9)]]
    for f in [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]: rf.faces.new([vs[j] for j in f])
    bmesh.ops.recalc_face_normals(rf, faces=rf.faces)
    boxm(wn, (-2.5, -2.68, 1.5), (-0.9, -2.5, 3.2)); boxm(wn, (0.9, -2.68, 1.5), (2.5, -2.5, 3.2)); boxm(wn, (3.5, -0.8, 1.5), (3.68, 0.8, 3.2))
    body = common.mesh_obj(sc, 'walls', wl, smooth=False); trunk = common.mesh_obj(sc, 'roof', rf, smooth=False); marks = common.mesh_obj(sc, 'windows', wn, smooth=False)
    turn([body, trunk, marks], 24); common.fit([body, trunk, marks], height=9.6, width=9.8); render(i, sc, 432, 432, dict(body=body, trunk=trunk, marks=marks))
def block(i, seed):   # a squared block of bedded stone with a paler top course, and a layer the page shows as snow
    sc = common.new_scene(); rnd = random.Random(seed); a, b, d = bmesh.new(), bmesh.new(), bmesh.new(); wd, hg = rnd.uniform(3.4, 4.2), rnd.uniform(6.0, 7.6)
    for bm, lo, hi, ro in [(a, 0, hg * 0.8, 0.22), (b, hg * 0.8, hg, 0.16), (d, hg - 0.05, hg + 0.55, 0.3)]:
        vs = boxm(bm, (-wd, -2.6, lo), (wd, 2.6, hi)); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
        for vt in bm.verts: n = common._noise.noise_vector(vt.co * 0.5 + Vector((seed, 0, 0))); vt.co += Vector((n.x, n.y, n.z * 0.4)) * ro
    body = common.mesh_obj(sc, 'block', a, smooth=False); trunk = common.mesh_obj(sc, 'course', b, smooth=False); marks = common.mesh_obj(sc, 'snow', d)
    turn([body, trunk, marks], 9); common.fit([body, trunk, marks], height=9.4, width=9.6); render(i, sc, 432, 432, dict(body=body, trunk=trunk, marks=marks))
if kind == 'flower': flower(0, 'star'); flower(1, 'daisy'); flower(2, 'cup'); flower(3, 'spike')
if kind == 'props': skep(0); cabin(1); block(2, 3); block(3, 11)
if kind == 'hoodoo': hoodoo(0, 3); hoodoo(1, 17)
if kind == 'wall': wall(0, 6)
if kind == 'birch': birch(0, 3, False); birch(1, 11, False); birch(2, 7, True)
if kind == 'palm': palm(0, 4, 2.2); palm(1, 9, -1.9); palm(2, 15, 0.9)
if kind == 'acacia': acacia(0, 2); acacia(1, 8)
if kind == 'cactus': cactus(0, 1, [(-1, 4.0, 3.1), (1, 5.2, 2.6)]); cactus(1, 2, [(1, 4.4, 3.4)]); cactus(2, 3, [(-1, 5.4, 2.2), (1, 3.6, 2.0)]); pear(3, 8)
if kind == 'bush': bush(0, 5, 4, 1.4); bush(1, 12, 5, 0.9); bush(2, 21, 3, 1.8)
