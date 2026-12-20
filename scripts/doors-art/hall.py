"""Doors: the stained-glass hall, built and rendered headless in Blender (Cycles).

Run (frames 0..N-1 of the slow change, sun climbing through the morning):
  blender -b --factory-startup -P scripts/doors-art/hall.py -- --out public/prototypes/doors/hall \
          --frames 10 --res 600 1000 --samples 160 [--only 0] [--chapter 0]

Every frame is rendered from the same camera with the same geometry; only the sun
(and anything else keyed to t) moves, so the page can cross-fade between frames and
the change reads as time passing, not as pictures swapping.
"""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, n=1, default=None, cast=str):
    if name not in argv: return default
    i = argv.index(name)
    vals = [cast(v) for v in argv[i + 1:i + 1 + n]]
    return vals if n > 1 else vals[0]

OUT = arg('--out', default='hall_out')
FRAMES = arg('--frames', default=10, cast=int)
RES = arg('--res', 2, default=[600, 1000], cast=int)
SAMPLES = arg('--samples', default=160, cast=int)
ONLY = arg('--only', default=None, cast=int)
CHAPTER = arg('--chapter', default=0, cast=int)
SAVE = arg('--save', default=None)

HW = 3.2          # half-width of the nave (walls at x = +-HW)
LEN = 25.0        # far wall at y = LEN
SPRING = 8.0      # vault springs at this height
WIN_Y = [2.0, 6.5, 11.0, 15.5, 20.0]
WIN_W, WIN_SILL, WIN_H = 1.3, 2.0, 4.2   # lancet width, sill height, straight height before the arch

# ---------------------------------------------------------------- scene
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
scene = bpy.context.scene
random.seed(7)

def mesh_obj(name, verts, faces, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    if mat: ob.data.materials.append(mat)
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat=None):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_obj(name, v, f, mat)

def lancet(w, sill, h, n=14):
    """2D (u, z) outline of an equilateral pointed arch window, anticlockwise."""
    pts = [(-w / 2, sill), (w / 2, sill), (w / 2, sill + h)]
    for i in range(1, n):                      # right arc: centre at left springing point
        a = math.radians(60) * i / n
        pts.append((-w / 2 + w * math.cos(a), sill + h + w * math.sin(a)))
    pts.append((0, sill + h + w * math.sin(math.radians(60))))
    for i in range(1, n):                      # left arc: centre at right springing point
        a = math.radians(120) + math.radians(60) * i / n
        pts.append((w / 2 + w * math.cos(a), sill + h + w * math.sin(a)))
    pts.append((-w / 2, sill + h))
    return pts

def prism(name, outline, axis_pos, depth_a, depth_b, plane='YZ', mat=None):
    """Extrude a 2D outline: plane YZ (outline u->y) through x in [a, b], or XZ (u->x) through y."""
    n = len(outline)
    def P(u, z, d): return (d, axis_pos + u, z) if plane == 'YZ' else (axis_pos + u, d, z)
    v = [P(u, z, depth_a) for u, z in outline] + [P(u, z, depth_b) for u, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_obj(name, v, f, mat)

def flat(name, outline, axis_pos, depth, plane='YZ', mat=None):
    def P(u, z): return (depth, axis_pos + u, z) if plane == 'YZ' else (axis_pos + u, depth, z)
    return mesh_obj(name, [P(u, z) for u, z in outline], [tuple(range(len(outline)))], mat)

def boolean_cut(target, cutters):
    for c in cutters:
        m = target.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = target
    for m in list(target.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    for c in cutters: bpy.data.objects.remove(c, do_unlink=True)

# ---------------------------------------------------------------- materials
def nodes_of(mat):
    mat.use_nodes = True; nt = mat.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    return nt, nt.nodes, nt.links

def stone(name, axes, base, scale=1.0, block=(0.62, 0.3), rough=0.75):
    mat = bpy.data.materials.new(name); nt, N, L = nodes_of(mat)
    out = N.new('ShaderNodeOutputMaterial'); bsdf = N.new('ShaderNodeBsdfPrincipled')
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); comb = N.new('ShaderNodeCombineXYZ')
    L.new(tc.outputs['Object'], sep.inputs[0])
    L.new(sep.outputs[axes[0]], comb.inputs[0]); L.new(sep.outputs[axes[1]], comb.inputs[1])
    br = N.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = scale
    br.inputs['Mortar Size'].default_value = 0.012
    br.inputs['Brick Width'].default_value = block[0]; br.inputs['Row Height'].default_value = block[1]
    br.inputs['Color1'].default_value = (*base, 1)
    br.inputs['Color2'].default_value = (*(c * 0.86 for c in base), 1)
    br.inputs['Mortar'].default_value = (*(c * 0.55 for c in base), 1)
    br.offset = 0.5
    L.new(comb.outputs[0], br.inputs['Vector'])
    noise = N.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 3.0; noise.inputs['Detail'].default_value = 8
    L.new(tc.outputs['Object'], noise.inputs['Vector'])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 0.35
    L.new(br.outputs['Color'], mix.inputs['A']); L.new(noise.outputs['Color'], mix.inputs['B'])
    L.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35
    L.new(br.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    L.new(bsdf.outputs[0], out.inputs[0])
    return mat

# ---- the glass designs, painted as images (numpy) so they can be art-directed
import numpy as np

RUBY, COBALT, GOLD, EMERALD, AMBER, VIOLET, WHITE = (
    (0.70, 0.03, 0.06), (0.03, 0.10, 0.62), (0.95, 0.66, 0.08), (0.04, 0.48, 0.18),
    (0.95, 0.38, 0.03), (0.38, 0.06, 0.55), (0.92, 0.88, 0.70))

def cells(xm, zm, spacing, rng):
    """Jittered-grid Voronoi in metres: piece id and distance to the nearest lead line."""
    x0, x1, z0, z1 = xm.min(), xm.max(), zm.min(), zm.max()
    gx, gz = max(1, int((x1 - x0) / spacing)), max(1, int((z1 - z0) / spacing))
    pts = np.array([(x0 + (i + rng.random()) * (x1 - x0) / gx, z0 + (j + rng.random()) * (z1 - z0) / gz)
                    for i in range(gx) for j in range(gz)], np.float32)
    pid = np.zeros(xm.shape, int); edge = np.zeros(xm.shape, np.float32)
    for r0 in range(0, xm.shape[0], 64):
        X, Z = xm[r0:r0 + 64, :, None], zm[r0:r0 + 64, :, None]
        d = np.sqrt((X - pts[:, 0]) ** 2 + (Z - pts[:, 1]) ** 2)
        two = np.argpartition(d, 1, axis=-1)[..., :2]
        dd = np.take_along_axis(d, two, -1)
        order = np.argsort(dd, -1)
        pid[r0:r0 + 64] = np.take_along_axis(two, order[..., :1], -1)[..., 0]
        dd = np.sort(dd, -1); edge[r0:r0 + 64] = (dd[..., 1] - dd[..., 0]) / 2
    return pid, edge

def paint_lancet(seed, w_m, h_m, px=(240, 980)):
    """A window in the Chartres manner: cobalt ground in small pieces, a stack of ruby
    medallions with gold rims and jewelled cores, a chequered border, lead everywhere."""
    rng = np.random.default_rng(seed)
    W_, H_ = px
    U, V = np.meshgrid((np.arange(W_) + 0.5) / W_, (np.arange(H_) + 0.5) / H_)
    xm, zm = (U - 0.5) * w_m, V * h_m                          # metres from centre line / sill
    col = np.zeros((H_, W_, 3)); lead = np.zeros((H_, W_), bool)
    pid, edge = cells(xm, zm, 0.17, rng)                       # ground pieces
    tint = rng.uniform(0.75, 1.2, pid.max() + 1)
    hue = rng.integers(0, 6, pid.max() + 1)
    ground = np.where(hue[pid, None] == 0, np.array(VIOLET), np.array(COBALT))
    col[:] = ground * tint[pid, None]
    lead |= edge < 0.011
    # border band, chequered ruby / gold, leaded at every square
    bw = 0.12
    border = np.abs(xm) > w_m / 2 - bw
    sq = np.floor(zm / 0.16).astype(int)
    bcol = np.where((sq % 2 == 0)[..., None], np.array(RUBY), np.array(GOLD))
    col[border] = bcol[border] * rng.uniform(0.85, 1.1)
    lead |= border & ((np.abs(np.abs(xm) - (w_m / 2 - bw)) < 0.012) | (np.abs(zm / 0.16 - np.round(zm / 0.16)) < 0.07))
    # medallions up the light
    step = 1.28; r = w_m / 2 - bw - 0.05
    palette = [(RUBY, GOLD, EMERALD), (RUBY, AMBER, COBALT), (EMERALD, GOLD, RUBY), (VIOLET, GOLD, AMBER)]
    k = 0
    for zc in np.arange(0.75, h_m - 0.9, step):
        dx, dz = xm, zm - zc; rr = np.hypot(dx, dz); ang = np.arctan2(dz, dx)
        fill, rim, core = palette[(k + seed) % len(palette)]; k += 1
        inside = rr < r
        col[inside] = np.array(fill) * rng.uniform(0.85, 1.1)
        wedge = np.floor((ang + math.pi) / (math.tau / 8)).astype(int)
        petal = inside & (rr < r * 0.7) & (wedge % 2 == 0)
        col[petal] = np.array(rim) * 0.95
        rimz = (rr > r * 0.86) & inside
        col[rimz] = np.array(GOLD)
        corez = rr < r * 0.24
        col[corez] = np.array(core)
        lead |= (np.abs(rr - r) < 0.014) | (np.abs(rr - r * 0.86) < 0.01) | (np.abs(rr - r * 0.24) < 0.01)
        lead |= inside & (rr < r * 0.7) & (rr > r * 0.24) & (np.abs(((ang + math.pi) / (math.tau / 8)) % 1 - 0.5) > 0.47)
        lead |= (np.abs(rr - r * 0.7) < 0.01) & inside
    # a white-gold trefoil at the head of the arch
    tz = h_m - 0.55
    for a in (math.pi / 2, math.pi / 2 + math.tau / 3, math.pi / 2 - math.tau / 3):
        cx, cz = 0.16 * math.cos(a), tz + 0.16 * math.sin(a)
        lobe = np.hypot(xm - cx, zm - cz) < 0.15
        col[lobe & ~border] = np.array(WHITE) * 0.9
        lead |= np.abs(np.hypot(xm - cx, zm - cz) - 0.15) < 0.012
    # grime and thickness: glass is never even
    col *= (0.8 + 0.4 * rng.random((H_, W_)))[..., None] ** 0.5
    col[lead] = 0.0
    return col

def paint_rose(seed, px=512):
    rng = np.random.default_rng(seed)
    U, V = np.meshgrid((np.arange(px) + 0.5) / px * 2 - 1, (np.arange(px) + 0.5) / px * 2 - 1)
    rr, ang = np.hypot(U, V), np.arctan2(V, U)
    col = np.tile(np.array(COBALT), (px, px, 1)) * 1.0
    lead = np.abs(rr - 1) < 0.012
    rings = [(0.0, 0.16, 1, [GOLD]), (0.16, 0.42, 12, [RUBY, EMERALD]), (0.42, 0.72, 12, [COBALT, VIOLET]),
             (0.72, 0.9, 24, [RUBY, GOLD, COBALT]), (0.9, 1.0, 48, [GOLD, RUBY])]
    for r0, r1, n, cols in rings:
        band = (rr >= r0) & (rr < r1)
        seg = np.floor((ang + math.pi) / (math.tau / n)).astype(int)
        cc = np.array(cols)[seg % len(cols)]
        col[band] = cc[band] * rng.uniform(0.85, 1.1)
        lead |= np.abs(rr - r1) < 0.008
        if n > 1: lead |= band & (np.abs(((ang + math.pi) / (math.tau / n)) % 1 - 0.5) > 0.47)
        # petals: a lighter lobe in the middle of each segment
        if n in (12,):
            mid = ((ang + math.pi) / (math.tau / n)) % 1 - 0.5
            lobe = band & (np.hypot(mid * 2.2, (rr - (r0 + r1) / 2) / (r1 - r0) * 2) < 0.6)
            col[lobe] = np.array(GOLD if r0 < 0.3 else WHITE) * 0.9
            lead |= band & (np.abs(np.hypot(mid * 2.2, (rr - (r0 + r1) / 2) / (r1 - r0) * 2) - 0.6) < 0.05)
    col *= (0.8 + 0.4 * rng.random((px, px)))[..., None] ** 0.5
    col[lead] = 0.0
    col[rr > 1] = 0.0
    return col

def to_image(name, rgb):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    rgba = np.concatenate([np.clip(rgb, 0, 4), np.ones((h, w, 1))], -1).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel()); img.pack()
    return img

def glass(name, image, uv, glow=1.6):
    """Seen directly it glows (backlit); to shadow rays it is tinted transparency, so the
    sun lays its colours on the floor. Leading lines are opaque, so the patches carry them.
    uv(N, L, sep) -> socket giving image coordinates from the object's own coordinates."""
    mat = bpy.data.materials.new(name); nt, N, L = nodes_of(mat)
    out = N.new('ShaderNodeOutputMaterial')
    tc = N.new('ShaderNodeTexCoord')
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs[0])
    tex = N.new('ShaderNodeTexImage'); tex.image = image; tex.interpolation = 'Linear'; tex.extension = 'CLIP'
    L.new(uv(N, L, sep), tex.inputs['Vector'])
    col = tex
    em = N.new('ShaderNodeEmission'); L.new(col.outputs['Color'], em.inputs['Color'])
    em.inputs['Strength'].default_value = glow
    tr = N.new('ShaderNodeBsdfTransparent'); L.new(col.outputs['Color'], tr.inputs['Color'])
    lp = N.new('ShaderNodeLightPath')
    mx = N.new('ShaderNodeMixShader')
    L.new(lp.outputs['Is Camera Ray'], mx.inputs['Fac'])
    L.new(tr.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs[0])
    return mat

def lin(N, L, sock, mul, add):
    m = N.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'
    L.new(sock, m.inputs[0]); m.inputs[1].default_value = mul; m.inputs[2].default_value = add
    return m.outputs[0]

def lancet_uv(y0, w, sill, h):
    def f(N, L, sep):
        c = N.new('ShaderNodeCombineXYZ')
        L.new(lin(N, L, sep.outputs['Y'], 1 / w, 0.5 - y0 / w), c.inputs[0])
        L.new(lin(N, L, sep.outputs['Z'], 1 / h, -sill / h), c.inputs[1])
        return c.outputs[0]
    return f

def rose_uv(r):
    def f(N, L, sep):
        c = N.new('ShaderNodeCombineXYZ')
        L.new(lin(N, L, sep.outputs['X'], 0.5 / r, 0.5), c.inputs[0])
        L.new(lin(N, L, sep.outputs['Z'], 0.5 / r, 0.5), c.inputs[1])
        return c.outputs[0]
    return f

M_FLOOR = stone('floor', ('X', 'Y'), (0.60, 0.52, 0.42), scale=0.55, block=(0.5, 0.5), rough=0.38)
M_WALL_Y = stone('wallY', ('Y', 'Z'), (0.76, 0.64, 0.48), scale=1.3)
M_WALL_X = stone('wallX', ('X', 'Z'), (0.76, 0.64, 0.48), scale=1.3)
M_VAULT = stone('vault', ('Y', 'X'), (0.62, 0.53, 0.42), scale=1.6)
M_RIB = stone('rib', ('Y', 'Z'), (0.55, 0.5, 0.42), scale=4)
WIN_APEX = WIN_H + WIN_W * math.sin(math.radians(60))
M_GLASSES = [glass(f'glass{i}', to_image(f'lancet{i}', paint_lancet(i + 3, WIN_W, WIN_APEX)),
                   lancet_uv(y, WIN_W, WIN_SILL, WIN_APEX)) for i, y in enumerate(WIN_Y)]

# ---------------------------------------------------------------- architecture
box('floor', -HW - 1, HW + 1, -3, LEN + 1, -0.2, 0, M_FLOOR)

left = box('wall_left', -HW - 0.45, -HW, -3, LEN + 0.5, 0, SPRING, M_WALL_Y)
outline = lancet(WIN_W, WIN_SILL, WIN_H)
boolean_cut(left, [prism(f'cut{i}', outline, y, -HW - 1, -HW + 0.3) for i, y in enumerate(WIN_Y)])
for i, y in enumerate(WIN_Y):
    flat(f'glass{i}', [(u * 0.98, WIN_SILL + (z - WIN_SILL) * 0.99) for u, z in outline], y, -HW - 0.22, 'YZ', M_GLASSES[i])

box('wall_right', HW, HW + 0.45, -3, LEN + 0.5, 0, SPRING, M_WALL_Y)
box('wall_back', -HW - 0.5, HW + 0.5, -3.45, -3.0, 0, SPRING + HW + 0.5, M_WALL_X)   # behind the camera: light enters only through glass

far = box('wall_far', -HW - 0.5, HW + 0.5, LEN, LEN + 0.45, 0, SPRING + HW + 0.5, M_WALL_X)
ROSE_Z, ROSE_R = 5.4, 2.0
circ = [(ROSE_R * math.cos(a), ROSE_Z + ROSE_R * math.sin(a)) for a in (math.tau * i / 64 for i in range(64))]
boolean_cut(far, [prism('rosecut', circ, 0, LEN - 0.3, LEN + 1, 'XZ')])
M_ROSE = glass('rose', to_image('rose', paint_rose(11)), rose_uv(ROSE_R), glow=1.3)
rose = flat('rose', [(x, z - ROSE_Z) for x, z in circ], 0, LEN + 0.2, 'XZ', M_ROSE)
rose.location.z = ROSE_Z
# a stone moulding round the rose
bpy.ops.mesh.primitive_torus_add(major_radius=ROSE_R + 0.06, minor_radius=0.12, location=(0, LEN - 0.02, ROSE_Z), rotation=(math.pi / 2, 0, 0))
bpy.context.object.data.materials.append(M_WALL_X)

# barrel vault (top half of a cylinder) and its ribs
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=HW, depth=LEN + 4, location=(0, LEN / 2, SPRING), rotation=(math.pi / 2, 0, 0))
vault = bpy.context.object; vault.data.materials.append(M_VAULT)
bm = bmesh.new(); bm.from_mesh(vault.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if (vault.matrix_world @ v.co).z < SPRING - 0.01], context='VERTS')
for f in bm.faces: f.normal_flip()
bm.to_mesh(vault.data); bm.free()
for y in [0.0] + [y + 2.25 for y in WIN_Y]:
    bpy.ops.mesh.primitive_torus_add(major_radius=HW - 0.08, minor_radius=0.13, major_segments=48, location=(0, y, SPRING), rotation=(math.pi / 2, 0, 0))
    rib = bpy.context.object; rib.data.materials.append(M_RIB)
    bm = bmesh.new(); bm.from_mesh(rib.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (rib.matrix_world @ v.co).z < SPRING - 0.02], context='VERTS')
    bm.to_mesh(rib.data); bm.free()

# engaged columns on the right wall, one under each rib
for y in [0.0] + [y + 2.25 for y in WIN_Y]:
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.32, depth=SPRING, location=(HW - 0.12, y, SPRING / 2))
    bpy.context.object.data.materials.append(M_WALL_X)
    box(f'cap{y}', HW - 0.5, HW, y - 0.42, y + 0.42, SPRING - 0.35, SPRING, M_WALL_X)
    box(f'base{y}', HW - 0.5, HW, y - 0.42, y + 0.42, 0, 0.3, M_WALL_X)
    # and the matching shafts between windows on the left
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.22, depth=SPRING, location=(-HW + 0.1, y, SPRING / 2))
    bpy.context.object.data.materials.append(M_WALL_X)

for ob in scene.objects:
    if ob.type == 'MESH':
        for p in ob.data.polygons: p.use_smooth = ob.name.startswith(('Cylinder', 'Torus'))

# a faint haze so the light shows its path
hz = box('haze', -HW + 0.05, HW - 0.05, -2.5, LEN - 0.05, 0.02, SPRING + HW - 0.2)
hm = bpy.data.materials.new('haze'); nt, N, L = nodes_of(hm)
vol = N.new('ShaderNodeVolumePrincipled'); vol.inputs['Density'].default_value = 0.04
vol.inputs['Anisotropy'].default_value = 0.55; vol.inputs['Color'].default_value = (0.95, 0.9, 0.85, 1)
L.new(vol.outputs[0], N.new('ShaderNodeOutputMaterial').inputs['Volume'])
hz.data.materials.append(hm)

# ---------------------------------------------------------------- light, camera, render
world = bpy.data.worlds.new('sky'); scene.world = world
nt, N, L = nodes_of(world)
bg = N.new('ShaderNodeBackground'); bg.inputs['Color'].default_value = (0.35, 0.48, 0.75, 1); bg.inputs['Strength'].default_value = 1.6
L.new(bg.outputs[0], N.new('ShaderNodeOutputWorld').inputs[0])

sun_data = bpy.data.lights.new('sun', 'SUN'); sun_data.angle = math.radians(0.7)
sun = bpy.data.objects.new('sun', sun_data); scene.collection.objects.link(sun)

def set_glow(mat, k):
    for n in mat.node_tree.nodes:
        if n.type == 'EMISSION': n.inputs['Strength'].default_value = k

def sun_at(t):
    if CHAPTER == 0:
        # Morning: the sun climbs and swings forward, so the patches slide down the right
        # wall and across the floor.
        el = math.radians(22 + 14 * t)
        az = math.radians(-30 + 52 * t)      # angle from straight-in (+x) toward the far wall (+y)
        to_sun = Vector((-math.cos(el) * math.cos(az), -math.cos(el) * math.sin(az), math.sin(el)))
        sun_data.color = (1.0, 0.80 + 0.12 * t, 0.58 + 0.27 * t)
        sun_data.energy = 10 + 2.0 * t
        for m in M_GLASSES: set_glow(m, 1.6)
        set_glow(M_ROSE, 1.3)
    else:
        # Late afternoon: the sun has gone round behind the rose window and is sinking, so
        # the rose's pattern creeps down the nave toward you and reddens; the side windows,
        # out of the sun now, dim to blue.
        el = math.radians(27 - 12 * t)
        to_sun = Vector((0.12, math.cos(el), math.sin(el))).normalized()
        sun_data.color = (1.0, 0.62 - 0.22 * t, 0.36 - 0.2 * t)
        sun_data.energy = 14 - 4 * t
        for m in M_GLASSES: set_glow(m, 0.55 - 0.25 * t)
        set_glow(M_ROSE, 2.4 - 0.6 * t)
    sun.rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()

cam_data = bpy.data.cameras.new('cam'); cam_data.lens = 19; cam_data.sensor_fit = 'VERTICAL'; cam_data.sensor_height = 36
cam = bpy.data.objects.new('cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam
cam.location = (0.5, -1.5, 1.6)
cam.rotation_euler = (math.radians(98), 0, math.radians(5))

r = scene.render
r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = RES; r.resolution_percentage = 100
c = scene.cycles
c.samples = SAMPLES; c.use_denoising = True
c.max_bounces = 6; c.volume_bounces = 1; c.transparent_max_bounces = 8
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'ONEAPI'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type != 'CPU'
    c.device = 'GPU'
except Exception as e:
    print('GPU unavailable, CPU render:', e)
vs = scene.view_settings
try: vs.view_transform = 'AgX'
except TypeError: pass
for want in ('AgX - Punchy', 'Punchy', 'AgX - Medium High Contrast', 'Medium High Contrast'):
    try: vs.look = want; print('look', want); break
    except TypeError: pass
vs.exposure = 1.7

fmts = [i.identifier for i in bpy.types.ImageFormatSettings.bl_rna.properties['file_format'].enum_items]
r.image_settings.file_format = 'WEBP' if 'WEBP' in fmts else 'PNG'
if r.image_settings.file_format == 'WEBP': r.image_settings.quality = 86
ext = '.webp' if r.image_settings.file_format == 'WEBP' else '.png'

if SAVE: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(SAVE))
os.makedirs(OUT, exist_ok=True)
todo = [ONLY] if ONLY is not None else range(FRAMES)
for i in todo:
    t = i / max(1, FRAMES - 1)
    sun_at(t)
    r.filepath = os.path.abspath(os.path.join(OUT, f'hall_c{CHAPTER}_{i:02d}{ext}'))
    bpy.ops.render.render(write_still=True)
    print('wrote', r.filepath)
