"""Vertical circulation: stairs, escalator trusses and balustrades, elevator shafts."""
import math

from sb_core import R
from sb_parts import *  # noqa: F401,F403
from sb_parts import CEIL, G_CONC, G_GROUND, G_PLAT, TAN30, Y1, Y2, balustrade, glass_x, glass_z

ESC_FLAT = 1.2


class Frame:
    """Bank-local coordinates: u along the travel direction from the foot, w across, y up."""

    def __init__(self, bank, level_y):
        self.bank = bank
        self.y0 = level_y[str(bank['lower'])]
        self.y1 = level_y[str(bank['upper'])]
        self.run = abs(bank['topS'] - bank['bottomS'])
        self.rise = self.y1 - self.y0

    def p(self, u, y, w):
        k = self.bank
        if k['axis'] == 'x':
            return (k['bottomS'] + k['sign'] * u, y, k['perp'] + w)
        return (k['perp'] + w, y, k['bottomS'] + k['sign'] * u)

    def surf(self, u):
        """Height of the walking surface at u."""
        if u <= 0:
            return self.y0
        if u >= self.run:
            return self.y1
        return self.y0 + self.rise * u / self.run

    def box(self, b, g, m, u0, u1, y0, y1, w0, w1):
        c = [self.p(u0, y0, w0), self.p(u1, y0, w0), self.p(u1, y0, w1), self.p(u0, y0, w1),
             self.p(u0, y1, w0), self.p(u1, y1, w0), self.p(u1, y1, w1), self.p(u0, y1, w1)]
        b.hexa(g, m, c)

    def prism(self, b, g, m, prof, w0, w1, caps=True, sides=True):
        """Extrudes a (u, y) polygon across the bank from w0 to w1."""
        n = len(prof)
        cu = sum(q[0] for q in prof) / n
        cy = sum(q[1] for q in prof) / n
        cen = self.p(cu, cy, (w0 + w1) / 2)
        if sides:
            for i in range(n):
                a, c = prof[i], prof[(i + 1) % n]
                pts = [self.p(a[0], a[1], w0), self.p(c[0], c[1], w0), self.p(c[0], c[1], w1), self.p(a[0], a[1], w1)]
                fc = self.p((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (w0 + w1) / 2)
                hint = (fc[0] - cen[0], fc[1] - cen[1], fc[2] - cen[2])
                b.poly(g, m, pts, hint)
        if caps:
            from sb_core import _triangulate
            for w, other in ((w0, w1), (w1, w0)):
                o = self.p(cu, cy, w)
                q = self.p(cu, cy, other)
                hint = (o[0] - q[0], o[1] - q[1], o[2] - q[2])
                for tri in _triangulate(prof):
                    b.poly(g, m, [self.p(prof[i][0], prof[i][1], w) for i in tri], hint)


def _profile(f, lift=0.0, flat=ESC_FLAT):
    return [(-flat, f.y0 + lift), (0.0, f.y0 + lift), (f.run, f.y1 + lift), (f.run + flat, f.y1 + lift)]


def _rail_along(b, g, f, w, lift, mat, width, height, flat=ESC_FLAT):
    pts = _profile(f, lift, flat)
    for i in range(len(pts) - 1):
        b.beam(g, mat, f.p(pts[i][0], pts[i][1], w), f.p(pts[i + 1][0], pts[i + 1][1], w), width, height)


def _glass_along(b, g, f, w, lo, hi, mat='GlassClear', flat=ESC_FLAT):
    pts = _profile(f, 0.0, flat)
    for i in range(len(pts) - 1):
        a, c = pts[i], pts[i + 1]
        b.poly(g, mat, [f.p(a[0], a[1] + lo, w), f.p(c[0], c[1] + lo, w), f.p(c[0], c[1] + hi, w),
                        f.p(a[0], a[1] + hi, w)])


def escalator(b, g, f, item):
    w0 = item['offset'] - item['width'] / 2
    w1 = item['offset'] + item['width'] / 2
    d = 1.05
    foot = d / TAN30
    # Truss clad in dark metal panels.
    prof = [(-ESC_FLAT, f.y0), (0.0, f.y0), (f.run, f.y1), (f.run + ESC_FLAT, f.y1), (f.run + ESC_FLAT, f.y1 - d),
            (f.run, f.y1 - d), (foot, f.y0)]
    # Lower the top faces a little so the animated steps (drawn by the app) sit above them.
    top = [(u, y - 0.04) if i < 4 else (u, y) for i, (u, y) in enumerate(prof)]
    f.prism(b, g, 'PanelDarkGrey', top, w0 - 0.14, w1 + 0.14)
    # Skirt, glass balustrade and moving handrail on both sides.
    for w in (w0 - 0.07, w1 + 0.07):
        _rail_along(b, g, f, w, 0.10, 'Stainless', 0.14, 0.20)
        _glass_along(b, g, f, w, 0.18, 0.92)
        _rail_along(b, g, f, w, 0.96, 'Rubber', 0.09, 0.07)
        # Newel ends.
        for u, y in ((-ESC_FLAT, f.y0), (f.run + ESC_FLAT, f.y1)):
            q = f.p(u, y, w)
            b.box(g, 'Stainless', q[0] - 0.08, q[0] + 0.08, y, y + 0.98, q[2] - 0.08, q[2] + 0.08)
    # Landing plates.
    for u0, u1, y in ((-ESC_FLAT - 0.5, -ESC_FLAT + 0.35, f.y0), (f.run + ESC_FLAT - 0.35, f.run + ESC_FLAT + 0.5, f.y1)):
        f.box(b, g, 'Stainless', u0, u1, y - 0.02, y + 0.012, w0 - 0.05, w1 + 0.05)


def stair(b, g, f, item, handrails=True):
    w0 = item['offset'] - item['width'] / 2
    w1 = item['offset'] + item['width'] / 2
    n = max(2, int(round(f.rise / 0.16)))
    du = f.run / n
    dy = f.rise / n
    d = 0.32
    # Treads, risers and nosings.
    for i in range(n):
        u0 = i * du
        yt = f.y0 + (i + 1) * dy
        b.poly(g, 'StairTread', [f.p(u0, yt, w0), f.p(u0 + du, yt, w0), f.p(u0 + du, yt, w1), f.p(u0, yt, w1)],
               (0, 1, 0))
        k = f.bank
        back = (-k['sign'], 0, 0) if k['axis'] == 'x' else (0, 0, -k['sign'])
        b.poly(g, 'StairTread', [f.p(u0, yt - dy, w0), f.p(u0, yt, w0), f.p(u0, yt, w1), f.p(u0, yt - dy, w1)], back)
        b.poly(g, 'StairNosing', [f.p(u0, yt + 0.004, w0), f.p(u0 + 0.05, yt + 0.004, w0),
                                  f.p(u0 + 0.05, yt + 0.004, w1), f.p(u0, yt + 0.004, w1)], (0, 1, 0))
    # Top landing.
    f.box(b, g, 'StairTread', f.run, f.run + ESC_FLAT, f.y1 - d, f.y1 - 0.001, w0, w1)
    # Waist slab below the steps with stringers on both sides.
    foot = d / TAN30
    waist = [(0.0, f.y0), (f.run, f.y1), (f.run, f.y1 - d - 0.12), (foot, f.y0)]
    f.prism(b, g, 'Concrete', [(0.0, f.y0 - 0.0), (f.run, f.y1 - 0.02), (f.run, f.y1 - d - 0.12), (foot + 0.3, f.y0)],
            w0 + 0.02, w1 - 0.02, caps=False)
    for w in (w0, w1):
        s = 0.05 if w == w0 else -0.05
        f.prism(b, g, 'PanelDarkGrey', [(-0.05, f.y0), (0.0, f.y0 + 0.22), (f.run, f.y1 + 0.22),
                                        (f.run + ESC_FLAT, f.y1 + 0.22), (f.run + ESC_FLAT, f.y1 - d - 0.12),
                                        (f.run, f.y1 - d - 0.12), (foot + 0.3, f.y0)],
                min(w, w + s), max(w, w + s))
    _ = waist
    if handrails:
        for w in (w0 + 0.09, w1 - 0.09):
            _rail_along(b, g, f, w, 0.92, 'Stainless', 0.05, 0.05, flat=ESC_FLAT)
            _glass_along(b, g, f, w - 0.0, 0.26, 0.86, flat=0.0)
            m = max(2, int(f.run / 1.5))
            for i in range(m + 1):
                u = f.run * i / m
                q = f.p(u, f.surf(u), w)
                b.box(g, 'Stainless', q[0] - 0.02, q[0] + 0.02, q[1] + 0.2, q[1] + 0.92, q[2] - 0.02, q[2] + 0.02)
        if item['width'] >= 2.8:
            wc = item['offset']
            _rail_along(b, g, f, wc, 0.92, 'Stainless', 0.05, 0.05)
            m = max(2, int(f.run / 1.5))
            for i in range(m + 1):
                u = f.run * i / m
                q = f.p(u, f.surf(u), wc)
                b.box(g, 'Stainless', q[0] - 0.02, q[0] + 0.02, q[1], q[1] + 0.92, q[2] - 0.02, q[2] + 0.02)


def bank(b, g, bank_def, level_y, support=True):
    f = Frame(bank_def, level_y)
    for item in bank_def['items']:
        if item['kind'] == 'escalator':
            escalator(b, g, f, item)
        else:
            stair(b, g, f, item)
    if support:
        # Pier below the upper part of the flight.
        u = f.run * 0.62
        y = f.surf(u) - 1.15
        half = bank_def['width'] / 2 - 0.5
        f.box(b, g, 'Concrete', u - 0.3, u + 0.3, f.y0, y, -half, -half + 0.6)
        f.box(b, g, 'Concrete', u - 0.3, u + 0.3, f.y0, y, half - 0.6, half)
        f.box(b, g, 'Concrete', u - 0.35, u + 0.35, y - 0.4, y + 0.1, -half, half)
    return f


def opening_rails(b, g, opening, bank_def, y, h=1.1, full_height=False):
    """Railing (or a full-height glass enclosure) around the slab opening of a bank on its upper floor."""
    sign = bank_def['sign']
    r = opening
    if bank_def['axis'] == 'x':
        closed = 'x' if sign > 0 else 'X'   # the end above the foot of the flight
        open_side = 'X' if sign > 0 else 'x'
    else:
        closed = 'z' if sign > 0 else 'Z'
        open_side = 'Z' if sign > 0 else 'z'
    if not full_height:
        from sb_parts import rect_balustrade
        rect_balustrade(b, g, r, y, h, open_sides=open_side)
        return
    H = 2.5
    fr = 'Stainless'
    corners = [(r['x0'], r['z0']), (r['x1'], r['z0']), (r['x1'], r['z1']), (r['x0'], r['z1'])]
    for (x, z) in corners:
        b.box(g, fr, x - 0.06, x + 0.06, y, y + H, z - 0.06, z + 0.06)
    sides = {'x': ((r['x0'], r['z0']), (r['x0'], r['z1'])), 'X': ((r['x1'], r['z0']), (r['x1'], r['z1'])),
             'z': ((r['x0'], r['z0']), (r['x1'], r['z0'])), 'Z': ((r['x0'], r['z1']), (r['x1'], r['z1']))}
    for key, (a, c) in sides.items():
        b.beam(g, fr, (a[0], y + H, a[1]), (c[0], y + H, c[1]), 0.12, 0.10)
        if key == open_side:
            # Sign band over the entrance (yellow / dark like the station wayfinding).
            b.beam(g, 'SignDark', (a[0], y + H - 0.32, a[1]), (c[0], y + H - 0.32, c[1]), 0.10, 0.5)
            mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
            q0 = (a[0] + (mid[0] - a[0]) * 0.1, a[1] + (mid[1] - a[1]) * 0.1)
            b.beam(g, 'SignYellow', (q0[0], y + H - 0.32, q0[1]), (mid[0], y + H - 0.32, mid[1]), 0.12, 0.34)
            continue
        b.poly(g, 'GlassClear', [(a[0], y + 0.12, a[1]), (c[0], y + 0.12, c[1]), (c[0], y + H, c[1]),
                                 (a[0], y + H, a[1])])
        b.beam(g, fr, (a[0], y + 0.06, a[1]), (c[0], y + 0.06, c[1]), 0.10, 0.12)
        b.beam(g, fr, (a[0], y + 1.1, a[1]), (c[0], y + 1.1, c[1]), 0.05, 0.05)
        length = math.hypot(c[0] - a[0], c[1] - a[1])
        n = max(1, int(round(length / 2.4)))
        for i in range(1, n):
            x = a[0] + (c[0] - a[0]) * i / n
            z = a[1] + (c[1] - a[1]) * i / n
            b.box(g, fr, x - 0.04, x + 0.04, y, y + H, z - 0.04, z + 0.04)
    _ = closed


def elevator_shaft(b, e, spec):
    """Glass shaft from the concourse to above the platform, with door frames on both floors."""
    r = e['shaft']
    ds = e['doorSign']
    fr = 'SteelGrey'
    top = Y2 + 3.1
    dz = r['z0'] if ds < 0 else r['z1']       # door face
    bz = r['z1'] if ds < 0 else r['z0']       # back face
    dw = spec['doorWidth'] / 2 + 0.08
    for seg, g, y0, y1 in (('lo', G_CONC, Y1, CEIL), ('hi', G_PLAT, Y2, top)):
        for x in (r['x0'], r['x1']):
            for z in (r['z0'], r['z1']):
                b.box(g, fr, x - 0.07, x + 0.07, y0, y1, z - 0.07, z + 0.07)
        ys = [y0 + 0.06] + [y0 + k for k in (2.35,)] + [y1 - 0.06]
        for y in ys:
            b.box(g, fr, r['x0'], r['x1'], y - 0.05, y + 0.05, r['z0'] - 0.05, r['z0'] + 0.05)
            b.box(g, fr, r['x0'], r['x1'], y - 0.05, y + 0.05, r['z1'] - 0.05, r['z1'] + 0.05)
            b.box(g, fr, r['x0'] - 0.05, r['x0'] + 0.05, y - 0.05, y + 0.05, r['z0'], r['z1'])
            b.box(g, fr, r['x1'] - 0.05, r['x1'] + 0.05, y - 0.05, y + 0.05, r['z0'], r['z1'])
        # Glass: back and both sides full height; door side beside and above the doorway.
        glass_x(b, g, r['x0'], r['x1'], y0, y1, bz, 'GlassClear')
        glass_z(b, g, r['z0'], r['z1'], y0, y1, r['x0'], 'GlassClear')
        glass_z(b, g, r['z0'], r['z1'], y0, y1, r['x1'], 'GlassClear')
        glass_x(b, g, r['x0'], e['x'] - dw, y0, y1, dz, 'GlassClear')
        glass_x(b, g, e['x'] + dw, r['x1'], y0, y1, dz, 'GlassClear')
        glass_x(b, g, e['x'] - dw, e['x'] + dw, y0 + 2.3, y1, dz, 'GlassClear')
        # Door frame and call panel.
        for x in (e['x'] - dw, e['x'] + dw):
            b.box(g, 'Stainless', x - 0.05, x + 0.05, y0, y0 + 2.3, dz - 0.09, dz + 0.09)
        b.box(g, 'Stainless', e['x'] - dw, e['x'] + dw, y0 + 2.2, y0 + 2.38, dz - 0.09, dz + 0.09)
        b.box(g, 'SignDark', e['x'] - dw, e['x'] + dw, y0 + 2.38, y0 + 2.62, dz + ds * 0.02, dz + ds * 0.10)
        px = e['x'] + dw + 0.22
        b.box(g, 'Stainless', px - 0.06, px + 0.06, y0 + 0.95, y0 + 1.25, dz + ds * 0.0, dz + ds * 0.06)
        if seg == 'hi':
            b.box(g, 'PanelDarkGrey', r['x0'] - 0.12, r['x1'] + 0.12, y1, y1 + 0.3, r['z0'] - 0.12, r['z1'] + 0.12)
    # Guide rails inside the shaft (visible through the glass).
    for x in (r['x0'] + 0.18, r['x1'] - 0.18):
        zc = (r['z0'] + r['z1']) / 2
        b.box(G_CONC, 'SteelDark', x - 0.04, x + 0.04, Y1, CEIL, zc - 0.04, zc + 0.04)
        b.box(G_PLAT, 'SteelDark', x - 0.04, x + 0.04, Y2, top, zc - 0.04, zc + 0.04)


__all__ = ['Frame', 'bank', 'escalator', 'stair', 'opening_rails', 'elevator_shaft', 'ESC_FLAT']
_ = (R, G_GROUND, balustrade)
