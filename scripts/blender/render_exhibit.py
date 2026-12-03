"""
Offline renders and AO bakes of the portfolio exhibits, with Blender as a Python module.

Reads the dump written by scripts/export-exhibits.mjs and builds one studio scene per exhibit:
PBR materials by finish, a procedural studio world (no downloaded HDRI), key / fill / rim area
lights, a floor that fades into the backdrop, and a physically scaled camera with depth of
field. Modes:

  still   cinematic still, desktop (16:9) and mobile (4:5) framings, PNG
  clip    the clip frames (exhibit's own choreography from the dump, eased camera move), PNG
  ao      Cycles AO baked to a per-vertex colour attribute, quantised to Uint8
  env     equirectangular studio environment (Radiance .hdr) from the same lighting rig

  python scripts/blender/render_exhibit.py --dump DIR --exhibit car --mode still --out DIR
      [--scale 0.25] [--samples N] [--frames a:b]

Everything is procedural; nothing here adds engineering data. No text is drawn in any frame.
Threads are fixed at 2 (shared machine); run it under `nice -n 10`.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

# ----------------------------------------------------------------------------- shots and moods
# Moods follow the home page chapter palettes and light colours (lib/v2/stagecraft.ts MOODS).
MOODS = {
    'night':     dict(bg='#0b0e12', floor='#1b2026', top='#3a4452', key='#fff3e4', fill='#9fb2cc', rim='#ffc29e', k=1.0, f=0.25, r=1.1, amb=0.35, exposure=0.1),
    'oxide':     dict(bg='#7c3320', floor='#8a3a24', top='#d98a68', key='#ffe2c8', fill='#ffb08a', rim='#fff0e0', k=1.0, f=0.3, r=1.0, amb=0.45, exposure=-0.1),
    'graphite':  dict(bg='#131417', floor='#202226', top='#4a4f58', key='#ffffff', fill='#a9c3ff', rim='#ff6a3a', k=1.0, f=0.22, r=1.6, amb=0.3, exposure=0.15),
    'bone':      dict(bg='#ebe7de', floor='#e4dfd4', top='#ffffff', key='#fff4e6', fill='#dfe7ff', rim='#ffffff', k=0.9, f=0.4, r=0.8, amb=0.9, exposure=-0.15),
    'blueprint': dict(bg='#0c1a2c', floor='#132338', top='#3b5a80', key='#f2f7ff', fill='#8fc4ff', rim='#bfe3ff', k=1.0, f=0.35, r=1.2, amb=0.45, exposure=0.1),
}

# view: direction from the subject towards the camera in three.js axes (x, y up, z), as the
# home page's exhibit `dir`; rot: the exhibit's turn about the vertical (asm.root.rotation.y).
SHOTS = {
    'wing-report': dict(mood='night', rot=0.0, view=(-1.0, 0.55, 0.45), lens=85, mlens=70, fill=0.86, orbit=(-14, 10), dof=0.5),
    'wing':        dict(mood='night', rot=0.0, view=(-1.0, 0.55, 0.45), lens=85, mlens=70, fill=0.86, orbit=(-14, 10), dof=0.5),
    'arm':         dict(mood='oxide', rot=0.4, view=(0.55, 0.32, 1.0), lens=70, mlens=60, fill=0.8, orbit=(-18, 12), dof=0.55),
    'car':         dict(mood='graphite', rot=0.0, view=(-0.95, 0.42, 0.85), lens=85, mlens=70, fill=0.84, orbit=(-22, 18), dof=0.25),
    'gearbox':     dict(mood='graphite', rot=-0.55, view=(0.42, 0.45, 1.0), lens=100, mlens=85, fill=0.8, orbit=(-16, 12), dof=0.5),
    'gripper':     dict(mood='bone', rot=0.45, view=(0.5, 0.25, 1.0), lens=100, mlens=85, fill=0.8, orbit=(-18, 14), dof=0.5),
    'engine':      dict(mood='graphite', moodx=dict(rim='#ffd6bd', r=1.0), rot=0.55, view=(0.55, 0.3, 1.0), lens=100, mlens=85, fill=0.82, orbit=(-16, 14), dof=0.5),
    'building':    dict(mood='blueprint', rot=-0.55, view=(0.8, 0.55, 1.0), lens=85, mlens=70, fill=0.84, orbit=(-20, 16), dof=0.6),
    'building-basement': dict(mood='blueprint', rot=-0.55, view=(0.8, 0.5, 1.0), lens=85, mlens=70, fill=0.84, orbit=(-20, 16), dof=0.6),
}
# Covers: casings that enclose other parts. While the enclosed parts are baked they are hidden,
# so the occlusion stays useful when the live site explodes or cuts the assembly open.
COVERS = {'car': ('body', 'housing'), 'gearbox': ('housing',), 'gripper': ('cover', 'enclosure')}

# display scale for the physically based camera: the building is shown as a table-top model
UNIT_OVERRIDE = {'building': 0.1, 'building-basement': 0.1}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def rgba(h, a=1.0):
    return (*srgb(h), a)


# ----------------------------------------------------------------------------- scene setup
def reset(threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'
    s.render.threads = threads
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    try:
        s.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        s.cycles.denoising_prefilter = 'ACCURATE'
    except Exception:
        pass
    s.cycles.use_adaptive_sampling = True
    s.cycles.max_bounces = 8
    s.cycles.diffuse_bounces = 3
    s.cycles.glossy_bounces = 4
    s.cycles.transmission_bounces = 8
    s.cycles.transparent_max_bounces = 8
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.cycles.blur_glossy = 1.0
    s.cycles.sample_clamp_indirect = 6.0
    s.render.film_transparent = False
    s.render.use_persistent_data = True
    # Khronos PBR Neutral keeps base colours faithful (the site's palette) while rolling off highlights
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.dither_intensity = 1.0
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_depth = '8'
    s.render.image_settings.color_mode = 'RGB'
    return s


def load_dump(dump, name):
    meta = json.load(open(os.path.join(dump, f'{name}.json')))
    buf = open(os.path.join(dump, f'{name}.bin'), 'rb').read()
    return meta, buf


Y_UP_TO_Z_UP = Matrix.Rotation(math.radians(90), 4, 'X')


def m4(elems):
    return Matrix(np.array(elems, dtype=np.float64).reshape(4, 4).T.tolist())


def build_meshes(meta, buf, unit, rot):
    col = bpy.data.collections.new('exhibit')
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new('exhibit', None)
    col.objects.link(root)
    root.matrix_world = Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(unit, 4) @ Y_UP_TO_Z_UP
    objs = []
    for p in meta['parts']:
        vc = p['vertexCount']
        P = np.frombuffer(buf, np.float32, vc * 3, p['position']).reshape(-1, 3)
        N = np.frombuffer(buf, np.float32, vc * 3, p['normal']).reshape(-1, 3)
        I = np.frombuffer(buf, np.uint32, p['indexCount'], p['index']) if p['index'] >= 0 else np.arange(vc, dtype=np.uint32)
        T = I.reshape(-1, 3)
        keep = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
        T = T[keep]
        me = bpy.data.meshes.new(p['key'])
        me.vertices.add(vc)
        me.vertices.foreach_set('co', P.ravel())
        me.loops.add(len(T) * 3)
        me.loops.foreach_set('vertex_index', T.ravel().astype(np.int32))
        me.polygons.add(len(T))
        me.polygons.foreach_set('loop_start', np.arange(0, len(T) * 3, 3, dtype=np.int32))
        me.update(calc_edges=True)
        me.shade_smooth()
        n = N.astype(np.float64)
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        n = np.where(ln > 1e-12, n / np.maximum(ln, 1e-12), np.array([0.0, 1.0, 0.0]))
        me.normals_split_custom_set_from_vertices(n.tolist())
        ob = bpy.data.objects.new(p['key'], me)
        col.objects.link(ob)
        ob.parent = root
        ob.matrix_parent_inverse = Matrix.Identity(4)
        ob.matrix_basis = m4(p['matrix'])
        ob['part'] = p['id'] or p['key']
        ob['used'] = np.unique(T).size  # vertices that belong to a face
        ob.hide_render = not p['visible']
        objs.append((ob, p))
    return root, objs


# ----------------------------------------------------------------------------- materials
class NB:
    """Small node-building helper."""

    def __init__(self, tree):
        self.t = tree
        self.n = tree.nodes
        self.l = tree.links

    def node(self, kind, **inputs):
        nd = self.n.new(kind)
        for k, v in inputs.items():
            if k.startswith('_'):
                setattr(nd, k[1:], v)
            else:
                nd.inputs[k].default_value = v
        return nd

    def link(self, a, b):
        self.l.new(a, b)


def noise(nb, scale, detail=4.0, stretch=None, coord=None):
    tc = coord or nb.node('ShaderNodeTexCoord')
    vec = tc.outputs['Object']
    if stretch:
        mp = nb.node('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = stretch
        nb.link(vec, mp.inputs['Vector'])
        vec = mp.outputs['Vector']
    nz = nb.node('ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=0.55)
    nb.link(vec, nz.inputs['Vector'])
    return nz


def vary(nb, socket_out, lo, hi):
    mr = nb.node('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.3
    mr.inputs['From Max'].default_value = 0.7
    mr.inputs['To Min'].default_value = lo
    mr.inputs['To Max'].default_value = hi
    nb.link(socket_out, mr.inputs['Value'])
    return mr.outputs['Result']


def bump(nb, height_out, strength, distance):
    b = nb.node('ShaderNodeBump', Strength=strength, Distance=distance)
    nb.link(height_out, b.inputs['Height'])
    return b.outputs['Normal']


FINISH = {
    # roughness, metallic, coat, coat roughness, sheen, extra
    'satin': (0.42, 0.0, 0.25, 0.25, 0.0),
    'paint': (0.32, 0.0, 0.7, 0.12, 0.0),
    'gloss': (0.2, 0.0, 1.0, 0.05, 0.0),
    'alloy': (0.3, 1.0, 0.0, 0.0, 0.0),
    'anodised': (0.38, 0.9, 0.0, 0.0, 0.0),
    'steel': (0.24, 1.0, 0.0, 0.0, 0.0),
    'brass': (0.28, 1.0, 0.0, 0.0, 0.0),
    'chrome': (0.06, 1.0, 0.0, 0.0, 0.0),
    'polymer': (0.45, 0.0, 0.0, 0.0, 0.15),
    'pla': (0.55, 0.0, 0.0, 0.0, 0.3),
    'tpu': (0.68, 0.0, 0.0, 0.0, 0.6),
    'rubber': (0.82, 0.0, 0.0, 0.0, 0.1),
    'composite': (0.38, 0.0, 0.5, 0.18, 0.0),
    'carbon': (0.35, 0.0, 1.0, 0.06, 0.0),
    'glass': (0.02, 0.0, 0.0, 0.0, 0.0),
    'pcb': (0.4, 0.0, 0.5, 0.25, 0.0),
    'concrete': (0.85, 0.0, 0.0, 0.0, 0.0),
    'regolith': (0.95, 0.0, 0.0, 0.0, 0.0),
}

_mat_cache = {}


def material(finish, base, opacity, unit, key=''):
    """A PBR material for a finish. Small procedural detail (roughness variation, brushing,
    print layers, carbon weave, cast texture) is sized in real millimetres via `unit`."""
    ck = (finish, base, round(opacity, 3), unit)
    if ck in _mat_cache:
        return _mat_cache[ck]
    rough, metal, coat, coat_r, sheen = FINISH.get(finish, FINISH['satin'])
    m = bpy.data.materials.new(f'{finish}-{base}')
    m.use_nodes = True
    nb = NB(m.node_tree)
    bsdf = nb.n.get('Principled BSDF')
    out = nb.n.get('Material Output')
    col = rgba(base)
    if metal > 0.5:  # metals read darker than the flat UI colour suggests; lift towards their F0
        col = tuple(min(1.0, 0.25 + 0.85 * c) for c in col[:3]) + (1.0,)
    bsdf.inputs['Base Color'].default_value = col
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = coat_r
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Sheen Roughness'].default_value = 0.5
    mm = 0.001 / unit  # one millimetre in object units
    tc = nb.node('ShaderNodeTexCoord')
    # roughness variation over a few centimetres, all finishes
    nz = noise(nb, 1.0 / (40 * mm), 3.0, coord=tc)
    nb.link(vary(nb, nz.outputs['Fac'], rough * 0.82, rough * 1.18), bsdf.inputs['Roughness'])
    if finish in ('alloy', 'steel', 'anodised'):
        # brushing: noise stretched along one object axis, into roughness and a faint bump
        br = noise(nb, 1.0 / (2 * mm), 2.0, stretch=(1.0, 1.0, 0.01), coord=tc)
        nb.link(bump(nb, br.outputs['Fac'], 0.05, 0.2 * mm), bsdf.inputs['Normal'])
        bsdf.inputs['Anisotropic'].default_value = 0.0
    elif finish in ('pla',):
        # FDM layer lines along the build axis (three.js y, object space), 0.2 mm pitch
        wv = nb.node('ShaderNodeTexWave', Scale=1.0, Distortion=0.4, Detail=0.0)
        wv.wave_type = 'BANDS'
        wv.bands_direction = 'Y'
        mp = nb.node('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1.0 / (0.2 * mm * 2 * math.pi),) * 3
        nb.link(tc.outputs['Object'], mp.inputs['Vector'])
        nb.link(mp.outputs['Vector'], wv.inputs['Vector'])
        nb.link(bump(nb, wv.outputs['Fac'], 0.12, 0.03 * mm), bsdf.inputs['Normal'])
    elif finish in ('rubber', 'tpu', 'concrete', 'regolith'):
        g = noise(nb, 1.0 / (0.6 * mm), 6.0, coord=tc)
        nb.link(bump(nb, g.outputs['Fac'], 0.25 if finish != 'concrete' else 0.4, 0.1 * mm), bsdf.inputs['Normal'])
        if finish in ('concrete', 'regolith'):
            cv = noise(nb, 1.0 / (80 * mm), 4.0, coord=tc)
            mix = nb.node('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.inputs['A'].default_value = tuple(c * 0.86 for c in col[:3]) + (1,)
            mix.inputs['B'].default_value = tuple(min(1, c * 1.1) for c in col[:3]) + (1,)
            nb.link(cv.outputs['Fac'], mix.inputs['Factor'])
            nb.link(mix.outputs['Result'], bsdf.inputs['Base Color'])
    elif finish == 'carbon':
        # 2 x 2 twill, about 3 mm tows: a checker of two tones under a clear coat
        ck = nb.node('ShaderNodeTexChecker', Scale=1.0)
        ck.inputs['Color1'].default_value = rgba('#1a1c20')
        ck.inputs['Color2'].default_value = rgba('#2c2f35')
        mp = nb.node('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1.0 / (6 * mm),) * 3
        mp.inputs['Rotation'].default_value = (0.0, 0.0, math.radians(45))
        nb.link(tc.outputs['Object'], mp.inputs['Vector'])
        nb.link(mp.outputs['Vector'], ck.inputs['Vector'])
        nb.link(ck.outputs['Color'], bsdf.inputs['Base Color'])
    elif finish == 'glass':
        bsdf.inputs['Transmission Weight'].default_value = 1.0
        bsdf.inputs['IOR'].default_value = 1.49  # cast acrylic
        bsdf.inputs['Roughness'].default_value = 0.03
        for lk in list(bsdf.inputs['Roughness'].links):
            nb.l.remove(lk)
        bsdf.inputs['Base Color'].default_value = tuple(min(1.0, 0.6 + 0.4 * c) for c in col[:3]) + (1,)
    elif finish == 'pcb':
        g = noise(nb, 1.0 / (1.5 * mm), 2.0, coord=tc)
        nb.link(bump(nb, g.outputs['Fac'], 0.08, 0.05 * mm), bsdf.inputs['Normal'])
    if opacity < 0.5 and finish != 'glass':
        # a ghosted casing on the site reads, in a photograph, as frosted clear plastic
        bsdf.inputs['Transmission Weight'].default_value = 1.0
        bsdf.inputs['IOR'].default_value = 1.49
        bsdf.inputs['Metallic'].default_value = 0.0
        for lk in list(bsdf.inputs['Roughness'].links):
            nb.l.remove(lk)
        bsdf.inputs['Roughness'].default_value = 0.22
        bsdf.inputs['Base Color'].default_value = tuple(min(1.0, 0.55 + 0.45 * c) for c in col[:3]) + (1,)
    m.diffuse_color = col
    _mat_cache[ck] = m
    return m


# ----------------------------------------------------------------------------- world, floor, lights
def world(mood):
    s = bpy.context.scene
    w = bpy.data.worlds.new('studio')
    s.world = w
    w.use_nodes = True
    nb = NB(w.node_tree)
    for nd in list(nb.n):
        if nd.type != 'OUTPUT_WORLD':
            nb.n.remove(nd)
    out = [nd for nd in nb.n if nd.type == 'OUTPUT_WORLD'][0]
    tc = nb.node('ShaderNodeTexCoord')
    sep = nb.node('ShaderNodeSeparateXYZ')
    nb.link(tc.outputs['Generated'], sep.inputs['Vector'])
    ramp = nb.node('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].position = 0.45
    cr.elements[0].color = rgba(mood['floor'])
    cr.elements[1].position = 0.85
    cr.elements[1].color = rgba(mood['top'])
    mr = nb.node('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -1.0
    mr.inputs['From Max'].default_value = 1.0
    nb.link(sep.outputs['Z'], mr.inputs['Value'])
    nb.link(mr.outputs['Result'], ramp.inputs['Fac'])
    env = nb.node('ShaderNodeBackground', Strength=mood['amb'])
    nb.link(ramp.outputs['Color'], env.inputs['Color'])
    cam = nb.node('ShaderNodeBackground', Color=rgba(mood['bg']), Strength=1.0)
    lp = nb.node('ShaderNodeLightPath')
    mix = nb.node('ShaderNodeMixShader')
    nb.link(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nb.link(env.outputs['Background'], mix.inputs[1])
    nb.link(cam.outputs['Background'], mix.inputs[2])
    nb.link(mix.outputs['Shader'], out.inputs['Surface'])
    return w


def floor(z, centre, r, mood):
    """A wide floor that fades into the backdrop colour away from the subject (an infinity cove)."""
    me = bpy.data.meshes.new('floor')
    S = r * 80
    me.from_pydata([(-S, -S, 0), (S, -S, 0), (S, S, 0), (-S, S, 0)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('floor', me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (centre.x, centre.y, z)
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    nb = NB(m.node_tree)
    bsdf = nb.n.get('Principled BSDF')
    out = nb.n.get('Material Output')
    bsdf.inputs['Base Color'].default_value = rgba(mood['floor'])
    bsdf.inputs['Roughness'].default_value = 0.55
    bsdf.inputs['Specular IOR Level'].default_value = 0.35
    tc = nb.node('ShaderNodeTexCoord')
    # radial distance from the subject in units of r
    vm = nb.node('ShaderNodeVectorMath', _operation='LENGTH')
    nb.link(tc.outputs['Object'], vm.inputs[0])
    mr = nb.node('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = r * 2.5
    mr.inputs['From Max'].default_value = r * 9.0
    nb.link(vm.outputs['Value'], mr.inputs['Value'])
    em = nb.node('ShaderNodeEmission', Color=rgba(mood['bg']), Strength=1.0)
    mix = nb.node('ShaderNodeMixShader')
    nb.link(mr.outputs['Result'], mix.inputs['Fac'])
    nb.link(bsdf.outputs['BSDF'], mix.inputs[1])
    nb.link(em.outputs['Emission'], mix.inputs[2])
    # only the camera sees the fade; light bouncing off the floor stays a plain diffuse floor
    lp = nb.node('ShaderNodeLightPath')
    mix2 = nb.node('ShaderNodeMixShader')
    nb.link(lp.outputs['Is Camera Ray'], mix2.inputs['Fac'])
    nb.link(bsdf.outputs['BSDF'], mix2.inputs[1])
    nb.link(mix.outputs['Shader'], mix2.inputs[2])
    nb.link(mix2.outputs['Shader'], out.inputs['Surface'])
    me.materials.append(m)
    return ob


def area_light(name, colour, power, size, loc, target, spread=180):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size = size
    ld.size_y = size * 0.6
    ld.color = srgb(colour)
    ld.energy = power
    ld.spread = math.radians(spread)
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = (target - Vector(loc)).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob


def lights(centre, r, mood, view_az, receivers=None):
    """Key high and to one side of the camera, a soft fill from the other side, a rim behind."""
    def at(az, el, dist):
        a, e = math.radians(az), math.radians(el)
        return (centre.x + dist * math.cos(e) * math.cos(a), centre.y + dist * math.cos(e) * math.sin(a), centre.z + dist * math.sin(e))
    base = 2.2  # W per m^2 of light distance squared; scaled so exposure is the same at any size
    dk, df, dr = 4.0 * r, 5.0 * r, 4.5 * r
    key = area_light('key', mood['key'], base * mood['k'] * dk * dk, 2.2 * r, at(view_az + 50, 50, dk), centre, 100)
    fill = area_light('fill', mood['fill'], base * mood['f'] * df * df, 3.5 * r, at(view_az - 70, 18, df), centre)
    # rim and the overhead strip light the exhibit only (light linking), so the floor keeps its pool of key light
    rim = area_light('rim', mood['rim'], base * 0.5 * mood['r'] * dr * dr, 1.4 * r, at(view_az + 165, 26, dr), centre, 60)
    strip = area_light('strip', '#ffffff', base * 0.4 * (5 * r) ** 2, 5.0 * r, at(view_az + 10, 80, 5 * r), centre, 90)
    strip.data.size_y = 0.4 * r
    if receivers is not None:
        for L in (rim, strip):
            try:
                L.light_linking.receiver_collection = receivers
            except Exception as e:
                print('light linking unavailable:', e)


# ----------------------------------------------------------------------------- framing
_PTS = {}


def world_points(objs, frame_mats=None, per_object=3000):
    """A subsample of every visible part's vertices, in world space; across the given frames if any."""
    pts = []
    for i, (ob, p) in enumerate(objs):
        if ob.hide_render:
            continue
        if ob.name not in _PTS:
            n = len(ob.data.vertices)
            co = np.empty(n * 3, np.float32)
            ob.data.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)[::max(1, n // per_object)]
            _PTS[ob.name] = co.astype(np.float64)
        c = _PTS[ob.name]
        c = np.hstack([c, np.ones((c.shape[0], 1))])
        mats = [ob.matrix_world] if frame_mats is None else [ob.parent.matrix_world @ M for M in frame_mats[i]]
        for M in mats:
            pts.append(c @ np.array(M).T)
    return np.vstack(pts)[:, :3]


def fit_camera(cam, P, target, az, el, lens, aspect, fill, sensor=36.0):
    """Places the camera on (az, el) around target so every point fits inside `fill` of the frame."""
    a, e = math.radians(az), math.radians(el)
    fwd = -Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    right = fwd.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(fwd).normalized()
    if aspect >= 1:
        tx = (sensor / 2) / lens
        ty = tx / aspect
    else:
        ty = (sensor / 2) / lens
        tx = ty * aspect
    t = np.array(target, dtype=np.float64)
    R_, U_, F_ = np.array(right), np.array(up), np.array(fwd)
    for _ in range(5):  # fit, then slide the target so the projected subject is centred, and refit
        Q = P - t
        x, y, f = Q @ R_, Q @ U_, Q @ F_
        d = float(np.max(np.maximum(np.abs(x) / (fill * tx), np.abs(y) / (fill * ty)) - f))  # depth of a point is d + f
        sx, sy = x / (d + f), y / (d + f)
        cx, cy = (sx.max() + sx.min()) / 2, (sy.max() + sy.min()) / 2
        t = t + R_ * cx * d + U_ * cy * d
    Q = P - t
    x, y, f = Q @ R_, Q @ U_, Q @ F_
    d = float(np.max(np.maximum(np.abs(x) / (fill * tx), np.abs(y) / (fill * ty)) - f))
    target = Vector(t.tolist())
    cam.location = target - fwd * d
    cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.sensor_width = sensor
    cam.data.sensor_fit = 'AUTO'
    return d, fwd, target


def dof(cam, target, P, fwd, d, frac):
    """Focus on the subject's centre; aperture chosen so the depth of field covers `frac` of its depth."""
    depth = float(np.ptp(P @ np.array(fwd)))
    f = cam.data.lens / 1000.0
    c = 0.03e-3  # full-frame circle of confusion
    n = (frac * depth) * f * f / (2 * c * d * d)
    n = float(min(16.0, max(1.8, n)))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = d
    cam.data.dof.aperture_fstop = n
    cam.data.dof.aperture_blades = 7
    cam.data.dof.aperture_rotation = math.radians(10)
    return n


def view_angles(shot):
    vx, vy, vz = shot['view']  # three.js axes -> Blender (x, -z, y)
    bx, by, bz = vx, -vz, vy
    az = math.degrees(math.atan2(by, bx))
    el = math.degrees(math.atan2(bz, math.hypot(bx, by)))
    return az, el


# ----------------------------------------------------------------------------- main
def setup(args, frame_mats_needed=False):
    s = reset(args.threads)
    meta, buf = load_dump(args.dump, args.exhibit)
    shot = SHOTS[args.exhibit]
    mood = dict(MOODS[shot['mood']], **shot.get('moodx', {}))
    unit = UNIT_OVERRIDE.get(args.exhibit, meta['unit'])
    root, objs = build_meshes(meta, buf, unit, shot['rot'])
    for ob, p in objs:
        ob.data.materials.append(material(p['finish'], p['base'], p['opacity'], unit, p['key']))
    bpy.context.view_layer.update()
    return s, meta, buf, shot, mood, unit, root, objs


def track_mats(meta, buf, objs):
    F = meta['frames']
    n = len(meta['parts'])
    T = np.frombuffer(buf, np.float32, F * n * 16, meta['trackOffset']).reshape(F, n, 16)
    return [[m4(T[f, i]) for f in range(F)] for i in range(n)]


def stage(s, objs, shot, mood, P_all, P_rest):
    centre = Vector(((P_rest[:, 0].min() + P_rest[:, 0].max()) / 2, (P_rest[:, 1].min() + P_rest[:, 1].max()) / 2, (P_rest[:, 2].min() + P_rest[:, 2].max()) / 2))
    r = float(np.max(np.linalg.norm(P_rest - np.array(centre), axis=1)))
    zf = float(P_all[:, 2].min())
    world(mood)
    floor(zf, centre, r, mood)
    az, el = view_angles(shot)
    lights(centre, r, mood, az, bpy.data.collections.get('exhibit'))
    s.view_settings.exposure = mood['exposure']
    camd = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', camd)
    s.collection.objects.link(cam)
    s.camera = cam
    return cam, centre, r, az, el


def render_still(args):
    s, meta, buf, shot, mood, unit, root, objs = setup(args)
    P = world_points(objs)
    cam, centre, r, az, el = stage(s, objs, shot, mood, P, P)
    s.cycles.samples = args.samples or 256
    s.cycles.adaptive_threshold = 0.015
    os.makedirs(args.out, exist_ok=True)
    log = {}
    for tag, (w, h, lens) in {'d': (2400, 1350, shot['lens']), 'm': (1080, 1350, shot['mlens'])}.items():
        s.render.resolution_x = int(w * args.scale)
        s.render.resolution_y = int(h * args.scale)
        s.render.resolution_percentage = 100
        d, fwd, tgt = fit_camera(cam, P, centre, az, el, lens, w / h, shot['fill'])
        n = dof(cam, tgt, P, fwd, d, shot['dof'])
        path = os.path.join(args.out, f'{args.exhibit}-{tag}.png')
        s.render.filepath = path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        log[tag] = dict(seconds=round(time.time() - t0, 1), size=[s.render.resolution_x, s.render.resolution_y], lens_mm=lens, fstop=round(n, 2), distance_m=round(d, 3), samples=s.cycles.samples)
        print(f'[still] {args.exhibit}-{tag}: {log[tag]}', flush=True)
    json.dump(log, open(os.path.join(args.out, f'{args.exhibit}-still.json'), 'w'), indent=1)


def ease(t):
    return t * t * (3 - 2 * t) if t < 1 else 1.0


def ease2(t):
    """Ease in and out (smootherstep)."""
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def render_clip(args):
    s, meta, buf, shot, mood, unit, root, objs = setup(args)
    F = meta['frames']
    mats = track_mats(meta, buf, objs)
    P_rest = world_points(objs)
    P_all = world_points(objs, [[mats[i][f] for f in range(0, F, 6)] + [mats[i][F - 1]] for i in range(len(objs))])
    cam, centre, r, az, el = stage(s, objs, shot, mood, P_all, P_rest)
    s.render.resolution_x = int(1280 * args.scale)
    s.render.resolution_y = int(720 * args.scale)
    s.render.resolution_percentage = 100
    s.render.fps = 24
    s.frame_start, s.frame_end = 1, F
    s.cycles.samples = args.samples or 48
    s.cycles.adaptive_threshold = args.threshold or 0.05
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 3
    s.cycles.max_bounces = 6
    s.render.use_motion_blur = not args.no_blur
    s.render.motion_blur_shutter = 0.5
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    # parts: one key per frame for the ones that move
    for i, (ob, p) in enumerate(objs):
        first = mats[i][0]
        if all((mats[i][f] - first).is_zero(1e-7) if hasattr(Matrix, 'is_zero') else np.allclose(np.array(mats[i][f]), np.array(first), atol=1e-7) for f in range(F)):
            ob.matrix_basis = first
            continue
        ob.rotation_mode = 'QUATERNION'
        for f in range(F):
            ob.matrix_basis = mats[i][f]
            ob.keyframe_insert('location', frame=f + 1)
            ob.keyframe_insert('rotation_quaternion', frame=f + 1)
            ob.keyframe_insert('scale', frame=f + 1)
    # camera: an eased orbit with a slow push in. Each frame is fitted to that frame's pose, then
    # target and distance are smoothed over time, so the camera eases back as an assembly opens.
    a0, a1 = shot['orbit']
    lens = shot['lens'] * 0.8
    angles, targets, dists = [], [], []
    for f in range(F):
        k = ease2(f / (F - 1))
        Pf = world_points(objs, [[mats[i][f]] for i in range(len(objs))])
        c = Vector(((Pf.min(0) + Pf.max(0)) / 2).tolist())
        ang = (az + a0 + (a1 - a0) * k, el + 4 * (1 - k) - 2)
        d, _, c = fit_camera(cam, Pf, c, ang[0], ang[1], lens, 16 / 9, shot['fill'] * 0.92)
        angles.append(ang); targets.append(np.array(c)); dists.append(d * (1.08 - 0.08 * k))
    win = max(1, F // 10)
    ker = np.exp(-0.5 * (np.arange(-win, win + 1) / (win / 2)) ** 2); ker /= ker.sum()
    sm = lambda a: np.array([np.sum(ker[:, None] * np.asarray(a)[np.clip(np.arange(f - win, f + win + 1), 0, F - 1)].reshape(len(ker), -1), axis=0) for f in range(F)])
    targets, dists = sm(targets), sm(dists)[:, 0]
    fstop = None
    for f in range(F):
        c = Vector(targets[f].tolist())
        a_, e_ = math.radians(angles[f][0]), math.radians(angles[f][1])
        fwd = -Vector((math.cos(e_) * math.cos(a_), math.cos(e_) * math.sin(a_), math.sin(e_)))
        cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        cam.location = c - fwd * float(dists[f])
        n = dof(cam, c, P_rest, fwd, float(dists[f]), shot['dof'] * 1.3)
        if fstop is None:
            fstop = n
        cam.data.dof.aperture_fstop = fstop
        cam.keyframe_insert('location', frame=f + 1)
        cam.keyframe_insert('rotation_euler', frame=f + 1)
        cam.data.dof.keyframe_insert('focus_distance', frame=f + 1)
    cam.data.dof.keyframe_insert('aperture_fstop', frame=1)
    os.makedirs(args.out, exist_ok=True)
    lo, hi = 1, F
    if args.frames:
        lo, hi = (int(x) for x in args.frames.split(':'))
    t_all = time.time()
    done = 0
    for f in range(lo, hi + 1, args.step):
        path = os.path.join(args.out, f'{args.exhibit}-{f:04d}.png')
        if os.path.exists(path) and not args.force:
            continue
        s.frame_set(f)
        s.render.filepath = path
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        done += 1
        print(f'[clip] {args.exhibit} frame {f}/{F} {time.time() - t0:.1f}s', flush=True)
    print(f'[clip] {args.exhibit}: {done} frames in {time.time() - t_all:.0f}s', flush=True)


def bake_ao(args):
    s, meta, buf, shot, mood, unit, root, objs = setup(args)
    P = world_points(objs)
    size = float(np.max(P.max(0) - P.min(0)))
    s.world = bpy.data.worlds.new('ao')
    # AO reach: about a tenth of the exhibit's largest size, matching the live voxel bake's reach
    s.world.light_settings.distance = args.ao_reach * size
    s.cycles.samples = args.samples or 128
    s.cycles.use_denoising = False
    s.render.bake.target = 'VERTEX_COLORS'
    s.render.bake.use_selected_to_active = False
    for ob, p in objs:
        me = ob.data
        a = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = a
        a.data.foreach_set('color', np.ones(len(me.vertices) * 4, np.float32))
    covers = COVERS.get(args.exhibit, ())
    late = lambda p: p['finish'] == 'glass' or p['opacity'] < 0.5 or (p['id'] or '') in covers
    # pass 1: every other part, with see-through parts and covers hidden;
    # pass 2: see-through parts and covers, with everything visible.
    t0 = time.time()
    for pass_ in (0, 1):
        sel = []
        for ob, p in objs:
            lt = late(p)
            ob.hide_render = (not p['visible']) or (pass_ == 0 and lt)
            ob.hide_set(False)
            ob.select_set(False)
            if p['visible'] and (lt == (pass_ == 1)):
                sel.append(ob)
        if not sel:
            continue
        for ob in sel:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = sel[0]
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        print(f'[ao] {args.exhibit} pass {pass_}: {len(sel)} meshes, {time.time() - t0:.0f}s', flush=True)
    # read back per vertex; vertices on no face (none in practice) stay fully open
    out, index, off = [], [], 0
    for ob, p in objs:
        me = ob.data
        vc = len(me.vertices)
        assert vc == p['vertexCount'], f"{p['key']}: Blender has {vc} vertices, dump {p['vertexCount']}"
        col = np.empty(vc * 4, np.float32)
        me.color_attributes['AO'].data.foreach_get('color', col)
        ao = col[0::4].copy()
        used = np.zeros(vc, bool)
        lv = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', lv)
        used[lv] = True
        ao[~used] = 1.0
        if not p['visible']:
            ao[:] = 1.0
        q = np.clip(np.round(ao * 255), 0, 255).astype(np.uint8)
        out.append(q.tobytes())
        index.append(dict(key=p['key'], id=p['id'], vertexCount=vc, offset=off, mean=round(float(ao.mean()), 3), min=round(float(ao.min()), 3)))
        off += vc
    os.makedirs(args.out, exist_ok=True)
    open(os.path.join(args.out, f'ao-{args.exhibit}.bin'), 'wb').write(b''.join(out))
    head = dict(
        format='uint8 per vertex, 0 = fully occluded, 255 = open; parts concatenated in the order listed',
        exhibit=args.exhibit, source=meta['note'], vertices=off,
        bake=dict(engine='Cycles AO bake to a per-vertex colour attribute (Blender %s)' % bpy.app.version_string, samples=s.cycles.samples, reach_fraction_of_size=args.ao_reach, late_parts=dict(rule='glass, opacity below 0.5, or a cover', covers=list(covers), note='baked last, with everything visible; hidden while the other parts were baked')),
        parts=index,
    )
    json.dump(head, open(os.path.join(args.out, f'ao-{args.exhibit}.json'), 'w'), indent=1)
    print(f'[ao] {args.exhibit}: {off} vertices, {len(index)} meshes, {time.time() - t0:.0f}s', flush=True)


def render_aoview(args):
    """Verification: the exhibit shaded only by the baked AO file, read back by vertex order."""
    s, meta, buf, shot, mood, unit, root, objs = setup(args)
    src = args.ao_dir or args.out
    head = json.load(open(os.path.join(src, f'ao-{args.exhibit}.json')))
    ao = np.frombuffer(open(os.path.join(src, f'ao-{args.exhibit}.bin'), 'rb').read(), np.uint8)
    assert len(ao) == head['vertices'] == meta['vertices'], 'AO file and dump disagree on the vertex total'
    m = bpy.data.materials.new('aoview')
    m.use_nodes = True
    nb = NB(m.node_tree)
    nb.n.remove(nb.n.get('Principled BSDF'))
    at = nb.node('ShaderNodeAttribute', _attribute_name='AOV')
    em = nb.node('ShaderNodeEmission')
    nb.link(at.outputs['Color'], em.inputs['Color'])
    nb.link(em.outputs['Emission'], nb.n.get('Material Output').inputs['Surface'])
    by_key = {p['key']: p for p in head['parts']}
    for ob, p in objs:
        e = by_key[p['key']]
        assert e['vertexCount'] == len(ob.data.vertices)
        v = ao[e['offset']:e['offset'] + e['vertexCount']].astype(np.float32) / 255
        a = ob.data.color_attributes.new('AOV', 'FLOAT_COLOR', 'POINT')
        c = np.repeat(v, 4); c[3::4] = 1
        a.data.foreach_set('color', c)
        ob.data.materials.clear()
        ob.data.materials.append(m)
    P = world_points(objs)
    s.world = bpy.data.worlds.new('flat')
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); s.collection.objects.link(cam); s.camera = cam
    centre = Vector(((P.min(0) + P.max(0)) / 2).tolist())
    az, el = view_angles(shot)
    s.render.resolution_x, s.render.resolution_y = 960, 540
    fit_camera(cam, P, centre, az, el, shot['lens'], 16 / 9, 0.9)
    s.cycles.samples = 8
    s.view_settings.view_transform = 'Standard'
    os.makedirs(args.out, exist_ok=True)
    s.render.filepath = os.path.join(args.out, f'ao-{args.exhibit}-check.png')
    bpy.ops.render.render(write_still=True)


def render_env(args):
    """Equirectangular studio environment from the same rig, as Radiance HDR, for the live site."""
    s = reset(args.threads)
    mood = MOODS[args.mood]
    centre, r = Vector((0, 0, 0)), 1.0
    world(mood)
    # the world's camera colour is the flat backdrop; for an environment map the lit gradient is wanted
    for nd in s.world.node_tree.nodes:
        if nd.type == 'MIX_SHADER':
            nd.inputs['Fac'].default_value = 0.0
            for lk in list(nd.inputs['Fac'].links):
                s.world.node_tree.links.remove(lk)
    lights(centre, r, mood, -90)
    # area lights are not seen by camera rays: replace each with an emissive card of the same output
    for ob in [o for o in s.objects if o.type == 'LIGHT']:
        L = ob.data
        w, h = L.size, L.size_y
        me = bpy.data.meshes.new(ob.name)
        me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
        card = bpy.data.objects.new(ob.name + '-card', me)
        s.collection.objects.link(card)
        card.matrix_world = ob.matrix_world
        m = bpy.data.materials.new(ob.name)
        m.use_nodes = True
        nb = NB(m.node_tree)
        nb.n.remove(nb.n.get('Principled BSDF'))
        em = nb.node('ShaderNodeEmission', Color=(*L.color, 1), Strength=L.energy / (w * h) / math.pi)
        nb.link(em.outputs['Emission'], nb.n.get('Material Output').inputs['Surface'])
        me.materials.append(m)
        bpy.data.objects.remove(ob)
    floor(-1.0, centre, r * 0.6, mood)
    camd = bpy.data.cameras.new('pano')
    camd.type = 'PANO'
    camd.panorama_type = 'EQUIRECTANGULAR'
    cam = bpy.data.objects.new('pano', camd)
    s.collection.objects.link(cam)
    cam.rotation_euler = (math.radians(90), 0, 0)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = args.env_size, args.env_size // 2
    s.cycles.samples = args.samples or 64
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.view_settings.exposure = 0
    s.render.image_settings.file_format = 'HDR'
    s.render.image_settings.color_depth = '32'
    os.makedirs(args.out, exist_ok=True)
    s.render.filepath = os.path.join(args.out, f'studio-{args.mood}.hdr')
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f'[env] {args.mood}: {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--dump')
    ap.add_argument('--exhibit')
    ap.add_argument('--mode', choices=['still', 'clip', 'ao', 'aoview', 'env'], required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--samples', type=int, default=0)
    ap.add_argument('--frames', default='')
    ap.add_argument('--step', type=int, default=1)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--no-blur', action='store_true')
    ap.add_argument('--threshold', type=float, default=0)
    ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--ao-reach', type=float, default=0.1)
    ap.add_argument('--mood', default='graphite')
    ap.add_argument('--ao-dir', default='')
    ap.add_argument('--env-size', type=int, default=2048)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    {'still': render_still, 'clip': render_clip, 'ao': bake_ao, 'aoview': render_aoview, 'env': render_env}[args.mode](args)
