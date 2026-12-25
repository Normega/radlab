# Pine plate for SenseCraft: form and light only, never colour. Run: python3 pine.py <outdir>
# Writes pine.webp: R = light, G = snow mask, B = trunk mask, A = cover. The page tints it.
import bpy, bmesh, math, random, sys, os
from mathutils import Vector
out = sys.argv[-1]; random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
# trunk
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=9, radius1=0.34, radius2=0.12, depth=6.0); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 3.0)); trunk = mesh_obj('trunk', bm)
# boughs: tiers of drooping, star-edged skirts, each a little turned and uneven
bm = bmesh.new(); snow = bm.loops.layers.color.new('snow')
H = 10.0; tiers = 7
for i in range(tiers):
    f = i / (tiers - 1); z0 = 1.5 + f * 6.6; rad = 3.3 * (1 - f) ** 0.85 + 0.55; top = z0 + 2.3 - f * 0.5; n = 22 - i * 2; rot = random.random() * 6.28
    apex = bm.verts.new((random.uniform(-.08, .08), random.uniform(-.08, .08), top if i < tiers - 1 else H))
    mid, skirt = [], []
    for j in range(n):
        a = rot + j / n * 6.2832; tip = 1.0 if j % 2 == 0 else 0.62; r = rad * tip * random.uniform(0.86, 1.1)
        mid.append(bm.verts.new((math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, z0 + (top - z0) * 0.42 + random.uniform(-.1, .1))))
        skirt.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z0 - (0.55 if tip == 1.0 else 0.05) * random.uniform(0.6, 1.2))))
    for j in range(n):
        k = (j + 1) % n
        fa = bm.faces.new((apex, mid[j], mid[k])); fb = bm.faces.new((mid[j], skirt[j], skirt[k], mid[k]))
        for l in fa.loops: l[snow] = (1, 1, 1, 1)
        for l in fb.loops: l[snow] = (1, 1, 1, 1) if l.vert in mid else (0, 0, 0, 1)
    bm.faces.new(list(reversed(skirt)))  # underside, so the tier below is shaded by it
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); boughs = mesh_obj('boughs', bm)
def mat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); build(nt, o); return m
def grey(nt, o): b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (0.8, 0.8, 0.8, 1); nt.links.new(b.outputs[0], o.inputs[0])
def flat(v):
    def f(nt, o): e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); nt.links.new(e.outputs[0], o.inputs[0])
    return f
def snowy(nt, o):
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'snow'; nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2
    add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'; mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 0.7
    r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.8; r.color_ramp.elements[1].position = 0.93; e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(nz.outputs[0], mul.inputs[0]); nt.links.new(a.outputs[0], add.inputs[0]); nt.links.new(mul.outputs[0], add.inputs[1]); nt.links.new(add.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
M = { 'grey': mat('grey', grey), 'white': mat('white', flat(1)), 'black': mat('black', flat(0)), 'snow': mat('snow', snowy) }
# one light from the right, in front and above, with a soft sky to fill the shade
bpy.ops.object.light_add(type='SUN'); sun = bpy.context.object; sun.data.energy = 2.3; sun.data.angle = 0.12
sun.rotation_euler = (Vector((0.62, -0.55, 0.56))).to_track_quat('Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.52, 0.6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
bpy.ops.object.camera_add(location=(0, -30, 5.0), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 10.8; sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 96; sc.render.resolution_x = 432; sc.render.resolution_y = 648; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
cam.data.ortho_scale = 10.8 * 648 / 432 / 1.5 * 1.0  # the long side is vertical: 10.8 units tall
cam.data.sensor_fit = 'VERTICAL'; cam.data.ortho_scale = 10.8
def shot(name, tm, bm_):
    trunk.data.materials.clear(); trunk.data.materials.append(M[tm]); boughs.data.materials.clear(); boughs.data.materials.append(M[bm_])
    sc.render.filepath = os.path.join(out, name); bpy.ops.render.render(write_still=True)
shot('_light.png', 'grey', 'grey'); sc.cycles.samples = 16; shot('_snow.png', 'black', 'snow'); shot('_trunk.png', 'white', 'black'); print('RENDER_OK')
