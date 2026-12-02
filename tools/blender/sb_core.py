"""
Geometry, material and export helpers for the station model.

All modelling code works in the app's coordinate system (metres, Y up,
X along the tracks, +Z east). The builder converts to Blender's Z-up space
(bx = x, by = -z, bz = y) so that the glTF exporter (Y up) restores the app
coordinates exactly.
"""
import math

import bpy
import numpy as np

# --------------------------------------------------------------------------- #
# Small vector helpers (tuples)                                                #
# --------------------------------------------------------------------------- #


def vadd(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def vsub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vmul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def vdot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vcross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def vlen(a):
    return math.sqrt(vdot(a, a))


def vnorm(a):
    l = vlen(a)
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 1.0, 0.0)


def vlerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def newell(pts):
    nx = ny = nz = 0.0
    n = len(pts)
    for i in range(n):
        a = pts[i]
        b = pts[(i + 1) % n]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    return (nx, ny, nz)


# --------------------------------------------------------------------------- #
# Rectangles (dicts with x0, x1, z0, z1 like the layout JSON)                  #
# --------------------------------------------------------------------------- #


def R(x0, x1, z0, z1):
    return {'x0': min(x0, x1), 'x1': max(x0, x1), 'z0': min(z0, z1), 'z1': max(z0, z1)}


def rect_subtract(base, holes, eps=1e-6):
    """Splits `base` into rectangles covering everything outside `holes`."""
    out = [dict(base)]
    for h in holes:
        nxt = []
        for r in out:
            ix0 = max(r['x0'], h['x0'])
            ix1 = min(r['x1'], h['x1'])
            iz0 = max(r['z0'], h['z0'])
            iz1 = min(r['z1'], h['z1'])
            if ix1 - ix0 <= eps or iz1 - iz0 <= eps:
                nxt.append(r)
                continue
            if r['x0'] < ix0 - eps:
                nxt.append(R(r['x0'], ix0, r['z0'], r['z1']))
            if ix1 < r['x1'] - eps:
                nxt.append(R(ix1, r['x1'], r['z0'], r['z1']))
            if r['z0'] < iz0 - eps:
                nxt.append(R(ix0, ix1, r['z0'], iz0))
            if iz1 < r['z1'] - eps:
                nxt.append(R(ix0, ix1, iz1, r['z1']))
        out = nxt
    return out


def cut_spans(s0, s1, cuts, min_len=0.05):
    """Parts of [s0, s1] that are not covered by any of the (a, b) cuts."""
    spans = [(s0, s1)]
    for a, b in cuts:
        a, b = min(a, b), max(a, b)
        nxt = []
        for p, q in spans:
            if b <= p or a >= q:
                nxt.append((p, q))
                continue
            if a - p > min_len:
                nxt.append((p, a))
            if q - b > min_len:
                nxt.append((b, q))
        spans = nxt
    return spans


def frange(a, b, step):
    """a, a+step, ... up to and including b (within tolerance)."""
    out = []
    n = int(math.floor((b - a) / step + 1e-6))
    for i in range(n + 1):
        out.append(a + i * step)
    return out


def spread(a, b, max_step):
    """Evenly spaced values from a to b with a spacing of at most max_step."""
    n = max(1, int(math.ceil((b - a) / max_step - 1e-6)))
    return [a + (b - a) * i / n for i in range(n + 1)]


# --------------------------------------------------------------------------- #
# Materials                                                                    #
# --------------------------------------------------------------------------- #

MATS = {}


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_linear(c):
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


def defmat(name, color='#808080', rough=0.7, metal=0.0, alpha=1.0, emit=None, emit_strength=1.0, tex=None,
           normal=None, emit_tex=None, tile=1.0, double=False, normal_strength=1.0):
    """Registers a material. `color` is an sRGB hex string; `tex` an image name."""
    MATS[name] = dict(color=color, rough=rough, metal=metal, alpha=alpha, emit=emit, emit_strength=emit_strength,
                      tex=tex, normal=normal, emit_tex=emit_tex, tile=float(tile), double=double,
                      normal_strength=normal_strength)
    return name


IMAGES = {}


def make_image(name, rgb, non_color=False):
    """Creates a packed Blender image from an (H, W, 3) float array (values 0..1, row 0 = bottom)."""
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(rgb, 0.0, 1.0)
    if non_color:
        img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    IMAGES[name] = img
    return img


def _build_material(name, spec):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = None
    for n in nt.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            bsdf = n
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    rgb = srgb_to_linear(hexrgb(spec['color']))
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Roughness'].default_value = spec['rough']
    bsdf.inputs['Metallic'].default_value = spec['metal']
    if spec['tex']:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = IMAGES[spec['tex']]
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if spec['normal']:
        ntex = nt.nodes.new('ShaderNodeTexImage')
        ntex.image = IMAGES[spec['normal']]
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = spec['normal_strength']
        nt.links.new(ntex.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    if spec['emit'] or spec['emit_tex']:
        e = srgb_to_linear(hexrgb(spec['emit'] or '#ffffff'))
        bsdf.inputs['Emission Color'].default_value = (*e, 1.0)
        bsdf.inputs['Emission Strength'].default_value = spec['emit_strength']
        if spec['emit_tex']:
            etex = nt.nodes.new('ShaderNodeTexImage')
            etex.image = IMAGES[spec['emit_tex']]
            nt.links.new(etex.outputs['Color'], bsdf.inputs['Emission Color'])
    if spec['alpha'] < 1.0:
        bsdf.inputs['Alpha'].default_value = spec['alpha']
        try:
            mat.surface_render_method = 'BLENDED'
        except Exception:  # older API
            mat.blend_method = 'BLEND'
    mat.use_backface_culling = not spec['double']
    return mat


# --------------------------------------------------------------------------- #
# Mesh builder                                                                 #
# --------------------------------------------------------------------------- #


class Part:
    __slots__ = ('v', 'f', 'uv', 'smooth')

    def __init__(self):
        self.v = []       # flat blender coordinates
        self.f = []       # tuples of vertex indices
        self.uv = []      # flat per-loop uvs
        self.smooth = []  # per face


class Builder:
    """Accumulates geometry per (group, material)."""

    def __init__(self):
        self.parts = {}

    def _part(self, group, mat):
        if mat not in MATS:
            raise KeyError('unknown material ' + mat)
        key = (group, mat)
        p = self.parts.get(key)
        if p is None:
            p = self.parts[key] = Part()
        return p

    # -- primitives --------------------------------------------------------- #

    @staticmethod
    def _box_uv(pts, n, tile):
        ax, ay, az = abs(n[0]), abs(n[1]), abs(n[2])
        out = []
        if ay >= ax and ay >= az:
            for q in pts:
                out.append((q[0] / tile, q[2] / tile))
        elif ax >= az:
            for q in pts:
                out.append((q[2] / tile, q[1] / tile))
        else:
            for q in pts:
                out.append((q[0] / tile, q[1] / tile))
        return out

    def poly(self, group, mat, pts, hint=None, smooth=False, uvs=None):
        """Adds one polygon; it is flipped if needed so that it faces `hint`."""
        n = newell(pts)
        if hint is not None and vdot(n, hint) < 0:
            pts = pts[::-1]
            if uvs is not None:
                uvs = uvs[::-1]
            n = (-n[0], -n[1], -n[2])
        p = self._part(group, mat)
        base = len(p.v) // 3
        for q in pts:
            p.v.extend((q[0], -q[2], q[1]))
        p.f.append(tuple(range(base, base + len(pts))))
        if uvs is None:
            uvs = self._box_uv(pts, n, MATS[mat]['tile'])
        for u in uvs:
            p.uv.extend(u)
        p.smooth.append(smooth)

    def mesh(self, group, mat, verts, faces, smooth=True):
        """Adds an indexed mesh (shared vertices, e.g. tubes); faces must face outwards."""
        p = self._part(group, mat)
        base = len(p.v) // 3
        tile = MATS[mat]['tile']
        for q in verts:
            p.v.extend((q[0], -q[2], q[1]))
        for f in faces:
            pts = [verts[i] for i in f]
            p.f.append(tuple(base + i for i in f))
            for u in self._box_uv(pts, newell(pts), tile):
                p.uv.extend(u)
            p.smooth.append(smooth)

    def box(self, group, mat, x0, x1, y0, y1, z0, z1, skip=''):
        """Axis-aligned box. `skip` lists faces to omit: x X y Y z Z (min / max side)."""
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        if z1 < z0:
            z0, z1 = z1, z0
        if 'x' not in skip:
            self.poly(group, mat, [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0))
        if 'X' not in skip:
            self.poly(group, mat, [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0))
        if 'y' not in skip:
            self.poly(group, mat, [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0))
        if 'Y' not in skip:
            self.poly(group, mat, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0))
        if 'z' not in skip:
            self.poly(group, mat, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1))
        if 'Z' not in skip:
            self.poly(group, mat, [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))

    def rbox(self, group, mat, r, y0, y1, pad=0.0, skip=''):
        self.box(group, mat, r['x0'] - pad, r['x1'] + pad, y0, y1, r['z0'] - pad, r['z1'] + pad, skip)

    def plane(self, group, mat, r, y, up=True):
        pts = [(r['x0'], y, r['z0']), (r['x1'], y, r['z0']), (r['x1'], y, r['z1']), (r['x0'], y, r['z1'])]
        self.poly(group, mat, pts, (0, 1 if up else -1, 0))

    def hexa(self, group, mat, c, skip=()):
        """Hexahedron from 8 corners: c[0..3] one face (ring), c[4..7] the opposite ring."""
        cen = (sum(q[0] for q in c) / 8, sum(q[1] for q in c) / 8, sum(q[2] for q in c) / 8)
        faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for k, f in enumerate(faces):
            if k in skip:
                continue
            pts = [c[i] for i in f]
            fc = (sum(q[0] for q in pts) / 4, sum(q[1] for q in pts) / 4, sum(q[2] for q in pts) / 4)
            self.poly(group, mat, pts, vsub(fc, cen))

    def beam(self, group, mat, a, b, w, h, up=(0, 1, 0)):
        """Rectangular bar from a to b: `w` across (horizontal), `h` along `up`."""
        d = vnorm(vsub(b, a))
        side = vcross(up, d)
        if vlen(side) < 1e-6:
            side = (1.0, 0.0, 0.0)
        side = vnorm(side)
        upv = vnorm(vcross(d, side))
        sw = vmul(side, w / 2)
        uh = vmul(upv, h / 2)
        ring = lambda p: [vadd(vadd(p, vmul(sw, -1)), vmul(uh, -1)), vadd(vadd(p, sw), vmul(uh, -1)),
                          vadd(vadd(p, sw), uh), vadd(vadd(p, vmul(sw, -1)), uh)]
        self.hexa(group, mat, ring(a) + ring(b))

    def tube(self, group, mat, a, b, r0, r1=None, n=8, caps=False, mid=None):
        """Round tube from a to b. `mid` (radius) makes a cigar shape tapering to r0 / r1 at the ends."""
        if r1 is None:
            r1 = r0
        d = vsub(b, a)
        length = vlen(d)
        if length < 1e-6:
            return
        d = vnorm(d)
        ref = (0.0, 1.0, 0.0) if abs(d[1]) < 0.95 else (1.0, 0.0, 0.0)
        u = vnorm(vcross(ref, d))
        v = vcross(d, u)
        stations = [(0.0, r0), (1.0, r1)] if mid is None else [(0.0, r0), (0.22, mid), (0.78, mid), (1.0, r1)]
        verts = []
        for t, r in stations:
            c = vadd(a, vmul(d, length * t))
            for i in range(n):
                ang = 2 * math.pi * i / n
                verts.append(vadd(c, vadd(vmul(u, math.cos(ang) * r), vmul(v, math.sin(ang) * r))))
        faces = []
        for s in range(len(stations) - 1):
            for i in range(n):
                j = (i + 1) % n
                faces.append((s * n + i, s * n + j, (s + 1) * n + j, (s + 1) * n + i))
        self.mesh(group, mat, verts, faces, smooth=True)
        if caps:
            self.poly(group, mat, verts[:n], vmul(d, -1))
            self.poly(group, mat, verts[-n:], d)

    def vcyl(self, group, mat, x, z, r, y0, y1, n=12, caps=True, r_top=None):
        self.tube(group, mat, (x, y0, z), (x, y1, z), r, r if r_top is None else r_top, n=n, caps=caps)

    def ball(self, group, mat, c, r, seg=6, rings=4, sy=1.0, jitter=0.0, seed=1):
        """UV sphere; `jitter` (0..1) pushes each vertex in or out for an irregular, organic outline."""
        state = [(seed * 2654435761 + 12345) % 4294967296 or 1]

        def k():
            if not jitter:
                return 1.0
            state[0] = (state[0] * 1664525 + 1013904223) % 4294967296
            return 1.0 + (state[0] / 4294967296.0 - 0.5) * 2.0 * jitter

        verts = [(c[0], c[1] - r * sy, c[2])]
        for i in range(1, rings):
            phi = math.pi * i / rings
            for j in range(seg):
                th = 2 * math.pi * j / seg
                q = k()
                verts.append((c[0] + q * r * math.sin(phi) * math.cos(th), c[1] - q * r * sy * math.cos(phi),
                              c[2] + q * r * math.sin(phi) * math.sin(th)))
        verts.append((c[0], c[1] + r * sy, c[2]))
        faces = []
        top = len(verts) - 1
        for j in range(seg):
            k2 = (j + 1) % seg
            faces.append((0, 1 + j, 1 + k2))
            faces.append((top, 1 + (rings - 2) * seg + k2, 1 + (rings - 2) * seg + j))
        for i in range(rings - 2):
            for j in range(seg):
                k2 = (j + 1) % seg
                a0 = 1 + i * seg
                a1 = 1 + (i + 1) * seg
                faces.append((a0 + j, a1 + j, a1 + k2, a0 + k2))
        self.mesh(group, mat, verts, faces, smooth=True)

    def extrude(self, group, mat, prof, axis, t0, t1, caps=True):
        """
        Extrudes a simple polygon along an axis.
        axis 'x': profile points are (z, y); 'y': (x, z); 'z': (x, y).
        """
        def to3(p, t):
            if axis == 'x':
                return (t, p[1], p[0])
            if axis == 'y':
                return (p[0], t, p[1])
            return (p[0], p[1], t)

        n = len(prof)
        cx = sum(p[0] for p in prof) / n
        cy = sum(p[1] for p in prof) / n
        area = 0.0
        for i in range(n):
            a, b = prof[i], prof[(i + 1) % n]
            area += a[0] * b[1] - b[0] * a[1]
        for i in range(n):
            a, b = prof[i], prof[(i + 1) % n]
            ex, ey = b[0] - a[0], b[1] - a[1]
            # outward normal of the edge in the profile plane
            nx, ny = (ey, -ex) if area > 0 else (-ey, ex)
            mid = to3(((a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny), 0)
            base = to3(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), 0)
            self.poly(group, mat, [to3(a, t0), to3(b, t0), to3(b, t1), to3(a, t1)], vsub(mid, base))
        if caps:
            axis_v = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]
            for tri in _triangulate(prof):
                self.poly(group, mat, [to3(prof[i], t0) for i in tri], vmul(axis_v, -1 if t1 > t0 else 1))
                self.poly(group, mat, [to3(prof[i], t1) for i in tri], vmul(axis_v, 1 if t1 > t0 else -1))
        _ = (cx, cy)

    # -- output -------------------------------------------------------------- #

    def stats(self):
        verts = sum(len(p.v) // 3 for p in self.parts.values())
        faces = sum(len(p.f) for p in self.parts.values())
        return verts, faces

    def realize(self, collection=None):
        """Creates the Blender objects: one empty per group with one mesh per material."""
        col = collection or bpy.context.scene.collection
        mats = {}
        groups = {}
        for (group, mname), part in sorted(self.parts.items()):
            if not part.f:
                continue
            if group not in groups:
                e = bpy.data.objects.new(group, None)
                col.objects.link(e)
                groups[group] = e
            if mname not in mats:
                mats[mname] = _build_material(mname, MATS[mname])
            me = bpy.data.meshes.new(group + '__' + mname)
            nv = len(part.v) // 3
            co = np.asarray(part.v, dtype=np.float32).reshape(nv, 3)
            me.from_pydata(co.tolist(), [], part.f)
            me.polygons.foreach_set('use_smooth', part.smooth)
            uvl = me.uv_layers.new(name='UVMap')
            uvl.data.foreach_set('uv', np.asarray(part.uv, dtype=np.float32))
            me.materials.append(mats[mname])
            me.update()
            ob = bpy.data.objects.new(group + '__' + mname, me)
            col.objects.link(ob)
            ob.parent = groups[group]
        return groups


def _triangulate(prof):
    """Ear clipping for a simple polygon; returns index triples."""
    n = len(prof)
    idx = list(range(n))
    area = 0.0
    for i in range(n):
        a, b = prof[i], prof[(i + 1) % n]
        area += a[0] * b[1] - b[0] * a[1]
    if area < 0:
        idx.reverse()

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    def inside(p, a, b, c):
        return cross(a, b, p) >= -1e-12 and cross(b, c, p) >= -1e-12 and cross(c, a, p) >= -1e-12

    out = []
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        m = len(idx)
        clipped = False
        for k in range(m):
            i0, i1, i2 = idx[(k - 1) % m], idx[k], idx[(k + 1) % m]
            a, b, c = prof[i0], prof[i1], prof[i2]
            if cross(a, b, c) <= 1e-12:
                continue
            if any(inside(prof[j], a, b, c) for j in idx if j not in (i0, i1, i2)):
                continue
            out.append((i0, i1, i2))
            idx.pop(k)
            clipped = True
            break
        if not clipped:
            break
    if len(idx) == 3:
        out.append(tuple(idx))
    return out


# --------------------------------------------------------------------------- #
# Scene / export / preview                                                     #
# --------------------------------------------------------------------------- #


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_glb(path, draco=False):
    kwargs = dict(
        filepath=path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_jpeg_quality=88,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        use_selection=False,
        export_draco_mesh_compression_enable=draco,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError as err:
        # Options differ slightly between Blender versions; retry with the essentials.
        print('gltf export: retrying with reduced options:', err)
        for k in ('export_jpeg_quality', 'export_skins', 'export_morph', 'export_texcoords', 'export_normals'):
            kwargs.pop(k, None)
        bpy.ops.export_scene.gltf(**kwargs)


def look_at(obj, target):
    from mathutils import Vector
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def render_previews(out_dir, shots, size=(1500, 860), hide=()):
    """Renders preview stills. `shots`: name -> (camera position, target, lens mm) in app coordinates."""
    import os
    scene = bpy.context.scene
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            scene.render.engine = eng
            break
        except Exception:
            continue
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 88
    world = bpy.data.worlds.new('preview')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (0.55, 0.68, 0.86, 1.0)
        bg.inputs[1].default_value = 0.9
    scene.world = world
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 4.0
    sun.angle = math.radians(2.0)
    so = bpy.data.objects.new('sun', sun)
    scene.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), math.radians(8), math.radians(-35))
    cam = bpy.data.cameras.new('cam')
    cam.clip_start = 0.5
    cam.clip_end = 6000
    co = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(co)
    scene.camera = co
    hidden = []
    for ob in bpy.data.objects:
        if any(ob.name.startswith(h) for h in hide):
            ob.hide_render = True
            hidden.append(ob)
    for name, (pos, target, lens) in shots.items():
        cam.lens = lens
        co.location = (pos[0], -pos[2], pos[1])
        look_at(co, (target[0], -target[2], target[1]))
        scene.render.filepath = os.path.join(out_dir, name + '.jpg')
        bpy.ops.render.render(write_still=True)
        print('rendered', scene.render.filepath)
    for ob in hidden:
        ob.hide_render = False
    bpy.data.objects.remove(so)
    bpy.data.objects.remove(co)
