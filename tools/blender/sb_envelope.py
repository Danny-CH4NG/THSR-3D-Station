"""Upper envelope: precast parapet band, roof supports, space-frame roof and its skin."""
import math

from sb_core import frange, spread
from sb_parts import CEIL, DECK, G_CONC, G_FRAME, G_PLAT, G_ROOF, SLAB1, STATION_X, Y1, Y2
from sb_platform import WALL_Z

MOD = 5.0          # space-frame module
DEPTH = 2.2        # structural depth
PARAPET_TOP = 15.9
PARAPET_Z = 25.45  # inner face


class Roof:
    def __init__(self, L):
        r = L['ROOF']
        self.x0, self.x1 = r['x0'], r['x1']
        self.half_end, self.half_mid = r['halfEnd'], r['halfMid']
        self.gap = r['gapHalf']
        self.eave, self.peak = r['eaveY'], r['peakY']
        self.half_len = (self.x1 - self.x0) / 2
        self.xc = (self.x0 + self.x1) / 2
        self.zlines = [self.gap + MOD * j for j in range(int((self.half_mid - self.gap) / MOD + 1e-6) + 1)]

    def hw(self, x):
        t = (x - self.xc) / self.half_len
        return self.half_end + (self.half_mid - self.half_end) * max(0.0, 1 - t * t)

    def top(self, z):
        k = min(1.0, abs(z) / self.half_mid)
        return self.peak - (self.peak - self.eave) * k * k

    def depth(self, x, z):
        return DEPTH * min(1.0, max(0.35, (self.hw(x) - abs(z)) / 9.0))

    def chord_top(self, z):
        return self.top(z) - 0.35

    def bottom(self, x, z):
        """Height of the bottom chord layer (used for hangers and drop tubes)."""
        if abs(z) < self.gap:
            return self.chord_top(self.gap) - 0.1
        return self.chord_top(z) - self.depth(x, z)


def parapet(b, L):
    """Light grey precast band below the roof, the shadow gap under it and the slab edge fascia."""
    for s in (-1, 1):
        z0, z1 = sorted((s * PARAPET_Z, s * (PARAPET_Z + 0.45)))
        b.box(G_PLAT, 'Precast', -STATION_X, STATION_X, CEIL - 0.3, PARAPET_TOP, z0, z1)
        # Coping and handrail.
        zc0, zc1 = sorted((s * (PARAPET_Z - 0.06), s * (PARAPET_Z + 0.51)))
        b.box(G_PLAT, 'RoofEdge', -STATION_X, STATION_X, PARAPET_TOP, PARAPET_TOP + 0.08, zc0, zc1)
        zr = s * (PARAPET_Z + 0.22)
        b.box(G_PLAT, 'SteelGrey', -STATION_X, STATION_X, PARAPET_TOP + 0.42, PARAPET_TOP + 0.48, zr - 0.03, zr + 0.03)
        for x in spread(-STATION_X + 0.5, STATION_X - 0.5, 2.5):
            b.box(G_PLAT, 'SteelGrey', x - 0.02, x + 0.02, PARAPET_TOP + 0.08, PARAPET_TOP + 0.42, zr - 0.02, zr + 0.02)
        # Dark recess between the curtain wall and the band.
        zd0, zd1 = sorted((s * 25.05, s * PARAPET_Z))
        b.box(G_PLAT, 'CeilingDark', -STATION_X, STATION_X, CEIL - 0.3, CEIL + 0.1, zd0, zd1)
        # Slab edge fascia at the concourse floor.
        zf0, zf1 = sorted((s * 24.9, s * 25.2))
        b.box(G_CONC, 'Precast', -STATION_X, STATION_X, SLAB1 - 0.25, Y1 + 0.02, zf0, zf1)
    # End walls of the back-of-house blocks.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * STATION_X, sx * (STATION_X + 0.25)))
        b.box(G_CONC, 'Precast', x0, x1, SLAB1 - 0.25, CEIL, -25.2, 25.2)
        b.box(G_PLAT, 'Precast', x0, x1, CEIL - 0.3, DECK + 0.2, -25.9, 25.9)
        for z in spread(-18, 18, 9.0):
            b.box(G_CONC, 'Louvre', min(x1, x1 + sx * 0.05), max(x1, x1 + sx * 0.05), Y1 + 1.5, Y1 + 3.8, z - 2.5, z + 2.5)


def _frame_nodes(rf):
    """Top and bottom nodes of the square-on-square-offset space frame of one wing (z > 0)."""
    xs = [rf.x0 + MOD * i for i in range(int(round((rf.x1 - rf.x0) / MOD)) + 1)]
    top = {}
    for i, x in enumerate(xs):
        for j, z in enumerate(rf.zlines):
            if z <= rf.hw(x) + 0.05:
                top[(i, j)] = (x, rf.chord_top(z), z)
    bot = {}
    for i in range(len(xs) - 1):
        for j in range(len(rf.zlines) - 1):
            if all(k in top for k in ((i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1))):
                x = xs[i] + MOD / 2
                z = rf.zlines[j] + MOD / 2
                bot[(i, j)] = (x, rf.chord_top(z) - rf.depth(x, z), z)
    return xs, top, bot


def roof_frame(b, L, rf):
    xs, top, bot = _frame_nodes(rf)
    g = G_FRAME
    for s in (-1, 1):
        def m(p):
            return (p[0], p[1], s * p[2])
        for (i, j), p in top.items():
            for k in ((i + 1, j), (i, j + 1)):
                if k in top:
                    b.tube(g, 'SteelWhite', m(p), m(top[k]), 0.10, n=6)
        for (i, j), p in bot.items():
            for k in ((i + 1, j), (i, j + 1)):
                if k in bot:
                    b.tube(g, 'SteelWhite', m(p), m(bot[k]), 0.10, n=6)
            for k in ((i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)):
                b.tube(g, 'SteelWhite', m(p), m(top[k]), 0.065, n=5)
            b.ball(g, 'SteelWhite', m(p), 0.2, seg=6, rings=4)
        # Edge members following the curved outline, tied back to the last full row of nodes.
        prev = None
        for i, x in enumerate(xs):
            z = rf.hw(x)
            p = (x, rf.chord_top(z), z)
            if prev is not None:
                b.tube(g, 'SteelWhite', m(prev), m(p), 0.13, n=6)
            js = [j for j in range(len(rf.zlines)) if (i, j) in top]
            if js and z - rf.zlines[js[-1]] > 0.4:
                b.tube(g, 'SteelWhite', m(top[(i, js[-1])]), m(p), 0.08, n=5)
            prev = p
    # Arched purlins across the central gap.
    for x in xs:
        a = (x, rf.chord_top(rf.gap), -rf.gap)
        c = (x, rf.chord_top(rf.gap), rf.gap)
        mid = (x, rf.chord_top(rf.gap) + 0.7, 0.0)
        b.tube(g, 'SteelWhite', a, mid, 0.09, n=6)
        b.tube(g, 'SteelWhite', mid, c, 0.09, n=6)
    b.tube(g, 'SteelWhite', (rf.x0, rf.chord_top(rf.gap) + 0.7, 0.0), (rf.x1, rf.chord_top(rf.gap) + 0.7, 0.0), 0.09, n=6)
    return xs, top, bot


def roof_supports(b, L, rf, bot):
    """Concrete wedge brackets on the parapet with diverging tapered tubes, and tree columns on the partition walls."""
    g = G_FRAME

    def node(x, z):
        """Nearest existing bottom node to (x, |z|)."""
        best = None
        for p in bot.values():
            d = (p[0] - x) ** 2 + (p[2] - z) ** 2
            if best is None or d < best[0]:
                best = (d, p)
        return best[1]

    for x in frange(-160, 160, 20):
        for s in (-1, 1):
            zb = PARAPET_Z + 0.22
            # Wedge bracket: wide at the parapet, leaning outwards to the node.
            y0, y1 = PARAPET_TOP + 0.08, PARAPET_TOP + 1.5
            zt = zb + 0.45
            c = [(x - 1.25, y0, s * (zb - 0.3)), (x + 1.25, y0, s * (zb - 0.3)), (x + 1.25, y0, s * (zb + 0.3)), (x - 1.25, y0, s * (zb + 0.3)),
                 (x - 0.5, y1, s * (zt - 0.28)), (x + 0.5, y1, s * (zt - 0.28)), (x + 0.5, y1, s * (zt + 0.28)), (x - 0.5, y1, s * (zt + 0.28))]
            b.hexa(g, 'Concrete', c)
            n0 = (x, y1 + 0.12, s * zt)
            b.ball(g, 'SteelWhite', n0, 0.34, seg=8, rings=5)
            z_out = 29.0 if rf.hw(x - 7.5) >= 31.5 and rf.hw(x + 7.5) >= 31.5 else 24.0
            targets = [node(x - 7.5, z_out), node(x + 7.5, z_out), node(x - 2.5, 19.0), node(x + 2.5, 19.0)]
            for k, t in enumerate(targets):
                r = 0.3 if k < 2 else 0.24
                b.tube(g, 'SteelWhite', n0, (t[0], t[1], s * t[2]), 0.11, 0.11, n=10, mid=r)
            # Tree column on the partition wall beside the through tracks.
            base = (x, DECK + 2.6, s * WALL_Z)
            head = (x, DECK + 6.4, s * (WALL_Z + 0.4))
            b.tube(g, 'SteelWhite', base, head, 0.26, 0.2, n=10)
            b.ball(g, 'SteelWhite', head, 0.3, seg=8, rings=5)
            for t in (node(x - 2.5, 9.0), node(x + 2.5, 9.0), node(x - 2.5, 14.0), node(x + 2.5, 14.0)):
                b.tube(g, 'SteelWhite', head, (t[0], t[1], s * t[2]), 0.09, 0.09, n=8, mid=0.17)


def roof_skin(b, L, rf):
    """Thin metal roof wings with a curved outline, edge fascia and a glazed strip over the through tracks."""
    g = G_ROOF
    nx = int(round((rf.x1 - rf.x0) / MOD))
    xs = [rf.x0 + MOD * i for i in range(nx + 1)]
    step = 2.5
    nz = int(math.ceil((rf.half_mid - rf.gap) / step))
    zl = [rf.gap + step * j for j in range(nz + 1)]
    for s in (-1, 1):
        verts = []
        for x in xs:
            hw = rf.hw(x)
            for z in zl:
                zz = min(z, hw)
                verts.append((x, rf.top(zz), s * zz))
        faces = []
        row = nz + 1
        for i in range(nx):
            for j in range(nz):
                a, c, d, e = i * row + j, (i + 1) * row + j, (i + 1) * row + j + 1, i * row + j + 1
                pa, pc, pd, pe = verts[a], verts[c], verts[d], verts[e]
                if abs(pa[2] - pe[2]) < 1e-4 and abs(pc[2] - pd[2]) < 1e-4:
                    continue
                faces.append((a, e, d, c) if s > 0 else (a, c, d, e))
        b.mesh(g, 'RoofSkin', verts, faces, smooth=True)
        # Underside: corrugated metal deck seen from the platforms.
        b.mesh(g, 'RoofSoffit', [(v[0], v[1] - 0.3, v[2]) for v in verts], [tuple(reversed(f)) for f in faces], smooth=True)
        # Edge fascia along the outline and along the central gap.
        for i in range(nx):
            za, zc = rf.hw(xs[i]), rf.hw(xs[i + 1])
            ya, yc = rf.top(za), rf.top(zc)
            b.poly(g, 'RoofFascia', [(xs[i], ya - 0.38, s * za), (xs[i + 1], yc - 0.38, s * zc), (xs[i + 1], yc + 0.04, s * zc),
                                   (xs[i], ya + 0.04, s * za)], (0, 0, s))
            b.poly(g, 'RoofFascia', [(xs[i], ya - 0.38, s * za), (xs[i + 1], yc - 0.38, s * zc),
                                   (xs[i + 1], yc - 0.30, s * (zc - 1.6)), (xs[i], ya - 0.30, s * (za - 1.6))], (0, -1, 0))
        yg = rf.top(rf.gap)
        b.box(g, 'RoofFascia', rf.x0, rf.x1, yg - 0.3, yg + 0.06, min(s * rf.gap, s * (rf.gap + 0.12)), max(s * rf.gap, s * (rf.gap + 0.12)))
        for x in (rf.x0, rf.x1):
            hw = rf.hw(x)
            pts = [(x, rf.top(min(z, hw)), s * min(z, hw)) for z in zl]
            for k in range(len(pts) - 1):
                if abs(pts[k][2] - pts[k + 1][2]) < 1e-4:
                    continue
                b.poly(g, 'RoofFascia', [(x, pts[k][1] - 0.38, pts[k][2]), (x, pts[k + 1][1] - 0.38, pts[k + 1][2]),
                                       (x, pts[k + 1][1] + 0.04, pts[k + 1][2]), (x, pts[k][1] + 0.04, pts[k][2])])
    # Glazed strip over the through tracks.
    yg = rf.top(rf.gap) - 0.1
    for i in range(nx):
        for s in (-1, 1):
            b.poly(g, 'GlassRoof', [(xs[i], yg, s * rf.gap), (xs[i + 1], yg, s * rf.gap), (xs[i + 1], yg + 0.62, 0.0), (xs[i], yg + 0.62, 0.0)])


def build(b, L, rf, parts=('parapet', 'frame', 'skin')):
    if 'parapet' in parts:
        parapet(b, L)
    if 'frame' in parts:
        _xs, _top, bot = roof_frame(b, L, rf)
        roof_supports(b, L, rf, bot)
    if 'skin' in parts:
        roof_skin(b, L, rf)


_ = (Y2,)
