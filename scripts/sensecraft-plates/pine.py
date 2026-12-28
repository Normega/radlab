# Pine plates for SenseCraft: form and light only, never colour.
# Run: python3 pine.py <outdir>   (writes _light/_snow/_trunk passes for each variant; pack.py makes the sheet)
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix
out = sys.argv[-1]
VARIANTS = [  # seed, tiers, width, lean, gap (chance a bough is missing), droop
    dict(seed=7,  tiers=9,  width=1.0,  lean=0.0,   gap=0.04, droop=0.34),   # full
    dict(seed=21, tiers=11, width=0.72, lean=0.03,  gap=0.10, droop=0.46),   # tall and narrow
    dict(seed=44, tiers=7,  width=1.12, lean=-0.07, gap=0.26, droop=0.28),   # old, open, leaning
]
def build(v):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; rnd = random.Random(v['seed'])
    def mesh_obj(name, bm):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
        for p in me.polygons: p.use_smooth = True
        return ob
    H = 10.0; lean = v['lean']
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.3, radius2=0.05, depth=H * 0.97)
    for vt in bm.verts: vt.co.z += H * 0.485; vt.co.x += lean * vt.co.z
    trunk = mesh_obj('trunk', bm)
    # boughs: soft drooping pads, a ring per tier, so light catches each one and the underside falls into shade
    bm = bmesh.new(); T = v['tiers']
    for i in range(T):
        f = i / (T - 1); z = 1.7 + f * (H - 2.9); rad = (3.1 * (1 - f) ** 0.8 + 0.35) * v['width']; n = max(5, int(round(11 - f * 6))); rot = rnd.random() * 6.28
        for j in range(n):
            if rnd.random() < v['gap'] and i > 0: continue
            a = rot + j / n * 6.2832 + rnd.uniform(-.12, .12); ln = rad * rnd.uniform(0.82, 1.12); wd = ln * rnd.uniform(0.34, 0.46) + 0.18; th = 0.2 + 0.13 * ln
            res = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0); vs = res['verts']
            droop = v['droop'] * rnd.uniform(0.75, 1.3)
            for vt in vs:
                x, y, zz = vt.co; u = (x + 1) / 2                      # 0 at the trunk, 1 at the tip
                taper = (1 - u) ** 0.55 * 0.85 + 0.15
                px = u * ln; py = y * wd * taper; pz = zz * th * taper + 0.55 * (1 - u) - droop * ln * u * u
                pz += 0.07 * math.sin(px * 5 + j) * (1 if zz < 0 else 0.3)   # ragged underside
                ca, sa = math.cos(a), math.sin(a); vt.co = Vector((px * ca - py * sa + lean * z, px * sa + py * ca, z + pz))
    res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)       # the leader at the top
    for vt in res['verts']: x, y, zz = vt.co; vt.co = Vector((x * 0.22 * (1 - (zz + 1) / 2 * 0.8) + lean * H * 0.95, y * 0.22 * (1 - (zz + 1) / 2 * 0.8), H - 1.0 + (zz + 1) * 0.6))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); boughs = mesh_obj('boughs', bm)
    def mat(name, fn):
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); fn(nt, o); return m
    def grey(nt, o): b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (0.8, 0.8, 0.8, 1); nt.links.new(b.outputs[0], o.inputs[0])
    def flat(val):
        def fn(nt, o): e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (val, val, val, 1); nt.links.new(e.outputs[0], o.inputs[0])
        return fn
    def snowy(nt, o):   # snow lies only on the flattest tops, with a loose edge, so green shows between
        g = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 0.5; add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'
        r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.92; r.color_ramp.elements[1].position = 1.05; e = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(g.outputs['Normal'], sep.inputs[0]); nt.links.new(nz.outputs[0], mul.inputs[0]); nt.links.new(sep.outputs[2], add.inputs[0]); nt.links.new(mul.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    M = dict(grey=mat('grey', grey), white=mat('white', flat(1)), black=mat('black', flat(0)), snow=mat('snow', snowy))
    bpy.ops.object.light_add(type='SUN'); sun = bpy.context.object; sun.data.energy = 2.6; sun.data.angle = 0.2    # from the right, in front and above
    sun.rotation_euler = Vector((0.62, -0.55, 0.56)).to_track_quat('Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.52, 0.6, 1); bg.inputs[1].default_value = 0.5
    bpy.ops.object.camera_add(location=(0, -30, 5.0), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object; cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'VERTICAL'; cam.data.ortho_scale = 10.8; sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.resolution_x = 864; sc.render.resolution_y = 1296; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    def shot(name, tm, bmat, samples):
        sc.cycles.samples = samples; trunk.data.materials.clear(); trunk.data.materials.append(M[tm]); boughs.data.materials.clear(); boughs.data.materials.append(M[bmat])
        sc.render.filepath = os.path.join(out, name); bpy.ops.render.render(write_still=True)
    return shot
for i, v in enumerate(VARIANTS):
    shot = build(v); shot(f'_light{i}.png', 'grey', 'grey', 64); shot(f'_snow{i}.png', 'black', 'snow', 12); shot(f'_trunk{i}.png', 'white', 'black', 12); print('RENDER_OK', i, flush=True)
