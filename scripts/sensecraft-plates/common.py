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
def stage(sc, w, h, top=(0.86, 1.0, 1.6), sun=2.6):
    """Camera, sun and sky for a frame 10.8 units tall whose foot sits at z = 0. Returns the materials."""
    bpy.ops.object.light_add(type='SUN'); s = bpy.context.object; s.data.energy = sun; s.data.angle = 0.2
    s.rotation_euler = Vector((0.62, -0.55, 0.56)).to_track_quat('Z', 'Y').to_euler()
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.52, 0.6, 1); bg.inputs[1].default_value = 0.5
    bpy.ops.object.camera_add(location=(0, -30, 5.0), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object; cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'VERTICAL'; cam.data.ortho_scale = 10.8; sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.resolution_x = w * 2; sc.render.resolution_y = h * 2; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    return dict(grey=_mat('grey', _grey), white=_mat('white', _flat(1)), black=_mat('black', _flat(0)), top=_mat('top', _top(*top)))
def shot(sc, out, name, pairs, samples):
    """pairs: [(object, material)]"""
    sc.cycles.samples = samples
    for ob, m in pairs: ob.data.materials.clear(); ob.data.materials.append(m)
    sc.render.filepath = os.path.join(out, name); bpy.ops.render.render(write_still=True)
