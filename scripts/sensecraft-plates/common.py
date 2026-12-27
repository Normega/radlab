# Shared by the plate scripts: one scene, one light from the right, and the passes pack.py reads.
import bpy, math, os
from mathutils import Vector
def new_scene(): bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene
def mesh_obj(sc, name, bm, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = smooth
    return ob
def _mat(name, fn):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); fn(nt, o); return m
def _grey(nt, o): b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (0.8, 0.8, 0.8, 1); nt.links.new(b.outputs[0], o.inputs[0])
def _flat(val):
    def fn(nt, o): e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (val, val, val, 1); nt.links.new(e.outputs[0], o.inputs[0])
    return fn
def _top(lo, hi, scale):   # white where a surface faces up, with a loose edge: where snow or moss lies
    def fn(nt, o):
        g = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 0.5; add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'
        r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = lo; r.color_ramp.elements[1].position = hi; e = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(g.outputs['Normal'], sep.inputs[0]); nt.links.new(nz.outputs[0], mul.inputs[0]); nt.links.new(sep.outputs[2], add.inputs[0]); nt.links.new(mul.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    return fn
def stage(sc, w, h, top=(0.86, 1.0, 1.6), sun=2.6, scale=10.8):
    """Camera, sun and sky for a frame `scale` units tall (10.8 unless a low, wide thing needs less) whose foot sits at z = 0. Returns the materials."""
    bpy.ops.object.light_add(type='SUN'); s = bpy.context.object; s.data.energy = sun; s.data.angle = 0.2
    s.rotation_euler = Vector((0.62, -0.55, 0.56)).to_track_quat('Z', 'Y').to_euler()
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.52, 0.6, 1); bg.inputs[1].default_value = 0.5
    bpy.ops.object.camera_add(location=(0, -30, scale * 0.463), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object; cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'VERTICAL'; cam.data.ortho_scale = scale; sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.resolution_x = w * 2; sc.render.resolution_y = h * 2; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    return dict(grey=_mat('grey', _grey), white=_mat('white', _flat(1)), black=_mat('black', _flat(0)), top=_mat('top', _top(*top)))
def shot(sc, out, name, pairs, samples):
    """pairs: [(object, material)]"""
    sc.cycles.samples = samples
    for ob, m in pairs: ob.data.materials.clear(); ob.data.materials.append(m)
    sc.render.filepath = os.path.join(out, name); bpy.ops.render.render(write_still=True)
# shapes shared by the model scripts
import bmesh as _bmesh
from mathutils import noise as _noise
def ball(bm, centre, radii, sub=3, rough=0.2, seed=0.0, floor=False):
    """A lumpy ball: an icosphere pushed in and out by smooth noise."""
    res = _bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    for vt in res['verts']:
        n = vt.co.normalized(); k = 1 + rough * _noise.noise(n * 2.0 + Vector((seed * 3.1, seed, 0))) + rough * 0.45 * _noise.noise(n * 6.0 + Vector((0, seed * 2.3, 0)))
        p = Vector((n.x * radii[0] * k, n.y * radii[1] * k, n.z * radii[2] * k)) + Vector(centre)
        if floor and p.z < 0: p.z = 0
        vt.co = p
    return res['verts']
def tube(bm, a, b, r0, r1, seg=8, caps=False):
    """A tapered limb from a to b."""
    a, b = Vector(a), Vector(b); d = b - a; res = _bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r0, radius2=r1, depth=d.length); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for v in res['verts']: v.co = q @ (v.co + Vector((0, 0, d.length / 2))) + a
def fit(objs, height=None, width=None):
    """Scale the objects together so the model stands `height` tall and spans no more than `width`, centred."""
    zs = [v.co.z for o in objs for v in o.data.vertices]; xs = [v.co.x for o in objs for v in o.data.vertices]
    s = min(height / max(zs) if height else 1e9, width / (max(xs) - min(xs)) if width else 1e9); cx = (max(xs) + min(xs)) / 2 if width else 0
    for o in objs:
        for v in o.data.vertices: v.co.x -= cx
        o.scale = (s, s, s)
