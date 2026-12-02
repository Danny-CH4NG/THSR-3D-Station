"""Shared constants and reusable building parts (glazing, railings, doors, trees...)."""
import math

from sb_core import R, cut_spans, spread, vadd, vlerp, vmul, vnorm, vsub

Y0 = 0.0     # ground
Y1 = 7.0     # concourse floor
Y2 = 15.0    # platform floor
CEIL = 12.4  # underside of the track deck = concourse ceiling
SLAB1 = 6.3  # underside of the concourse slab
DECK = 13.4  # top of the track deck
RAIL = 13.75
STATION_X = 170.0
TAN30 = math.tan(math.pi / 6)

G_SITE = 'L0_site'
G_GROUND = 'L0_ground'
G_CONC = 'L1_concourse'
G_CEIL = 'L2_ceiling'
G_PLAT = 'L2_platform'
G_ROOF = 'L3_roofSkin'
G_FRAME = 'L3_roofFrame'


# --------------------------------------------------------------------------- #
# Glazing and walls                                                            #
# --------------------------------------------------------------------------- #


def glass_x(b, g, x0, x1, y0, y1, z, mat='GlassGreen'):
    b.poly(g, mat, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)])


def glass_z(b, g, z0, z1, y0, y1, x, mat='GlassGreen'):
    b.poly(g, mat, [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)])


def glazing_x(b, g, x0, x1, y0, y1, z, mod=2.5, transoms=(), glass='GlassGreen', frame='SteelGrey', depth=0.14,
              fw=0.07):
    """Curtain wall in the plane z = const."""
    if x1 - x0 < 0.05:
        return
    glass_x(b, g, x0, x1, y0, y1, z, glass)
    for x in spread(x0, x1, mod):
        b.box(g, frame, x - fw / 2, x + fw / 2, y0, y1, z - depth / 2, z + depth / 2)
    for t in (y0 + fw / 2, *transoms, y1 - fw / 2):
        b.box(g, frame, x0, x1, t - fw / 2, t + fw / 2, z - depth / 2, z + depth / 2)


def glazing_z(b, g, z0, z1, y0, y1, x, mod=2.5, transoms=(), glass='GlassGreen', frame='SteelGrey', depth=0.14,
              fw=0.07):
    """Curtain wall in the plane x = const."""
    if z1 - z0 < 0.05:
        return
    glass_z(b, g, z0, z1, y0, y1, x, glass)
    for z in spread(z0, z1, mod):
        b.box(g, frame, x - depth / 2, x + depth / 2, y0, y1, z - fw / 2, z + fw / 2)
    for t in (y0 + fw / 2, *transoms, y1 - fw / 2):
        b.box(g, frame, x - depth / 2, x + depth / 2, t - fw / 2, t + fw / 2, z0, z1)


def balustrade(b, g, p0, p1, h=1.1, glass='GlassClear', rail='Stainless', post_step=1.6, posts=True):
    """Glass balustrade between two base points (may slope)."""
    d = vsub(p1, p0)
    length = math.hypot(d[0], d[2])
    if length < 0.05:
        return
    up = (0.0, h, 0.0)
    b.poly(g, glass, [p0, p1, vadd(p1, (0, h - 0.04, 0)), vadd(p0, (0, h - 0.04, 0))])
    b.beam(g, rail, vadd(p0, up), vadd(p1, up), 0.06, 0.05)
    b.beam(g, rail, vadd(p0, (0, 0.05, 0)), vadd(p1, (0, 0.05, 0)), 0.05, 0.08)
    if posts:
        n = max(1, int(math.ceil(length / post_step)))
        for i in range(n + 1):
            q = vlerp(p0, p1, i / n)
            b.box(g, rail, q[0] - 0.025, q[0] + 0.025, q[1], q[1] + h, q[2] - 0.025, q[2] + 0.025)


def rect_balustrade(b, g, r, y, h=1.1, open_sides='', **kw):
    """Balustrade around a rectangle; open_sides lists sides to leave open: x X z Z."""
    if 'x' not in open_sides:
        balustrade(b, g, (r['x0'], y, r['z0']), (r['x0'], y, r['z1']), h, **kw)
    if 'X' not in open_sides:
        balustrade(b, g, (r['x1'], y, r['z0']), (r['x1'], y, r['z1']), h, **kw)
    if 'z' not in open_sides:
        balustrade(b, g, (r['x0'], y, r['z0']), (r['x1'], y, r['z0']), h, **kw)
    if 'Z' not in open_sides:
        balustrade(b, g, (r['x0'], y, r['z1']), (r['x1'], y, r['z1']), h, **kw)


def door_portal_x(b, g, xc, w, y, z, h=2.7, frame='Stainless', glass='GlassClear', sign='SignDark', top=None):
    """Automatic door set in a wall along x (plane z = const): frame, open leaves, header band."""
    x0, x1 = xc - w / 2, xc + w / 2
    for x in (x0, x1):
        b.box(g, frame, x - 0.09, x + 0.09, y, y + h, z - 0.12, z + 0.12)
    b.box(g, frame, x0, x1, y + h, y + h + 0.14, z - 0.12, z + 0.12)
    # Sliding leaves parked at the jambs, fixed side lights.
    leaf = w * 0.18
    for s, x in ((1, x0), (-1, x1)):
        glass_x(b, g, x, x + s * leaf, y + 0.05, y + h, z + 0.05, glass)
        b.box(g, frame, x + s * leaf - 0.03, x + s * leaf + 0.03, y, y + h, z + 0.02, z + 0.08)
    if top is not None and top > y + h + 0.2:
        b.box(g, sign, x0, x1, y + h + 0.14, min(top, y + h + 0.75), z - 0.07, z + 0.07)
        if top > y + h + 0.8:
            glass_x(b, g, x0, x1, y + h + 0.75, top, z, glass)


def door_portal_z(b, g, zc, w, y, x, h=2.7, frame='Stainless', glass='GlassClear', sign='SignDark', top=None):
    z0, z1 = zc - w / 2, zc + w / 2
    for z in (z0, z1):
        b.box(g, frame, x - 0.12, x + 0.12, y, y + h, z - 0.09, z + 0.09)
    b.box(g, frame, x - 0.12, x + 0.12, y + h, y + h + 0.14, z0, z1)
    leaf = w * 0.18
    for s, z in ((1, z0), (-1, z1)):
        glass_z(b, g, min(z, z + s * leaf), max(z, z + s * leaf), y + 0.05, y + h, x + 0.05, glass)
        b.box(g, frame, x + 0.02, x + 0.08, y, y + h, z + s * leaf - 0.03, z + s * leaf + 0.03)
    if top is not None and top > y + h + 0.2:
        b.box(g, sign, x - 0.07, x + 0.07, y + h + 0.14, min(top, y + h + 0.75), z0, z1)
        if top > y + h + 0.8:
            glass_z(b, g, z0, z1, y + h + 0.75, top, x, glass)


def wall_with_doors_x(b, g, x0, x1, y0, y1, z, doors, mod=2.5, transoms=(), door_h=2.7, **kw):
    """Curtain wall along x with door openings [(xc, w), ...]."""
    cuts = [(xc - w / 2, xc + w / 2) for xc, w in doors if x0 < xc < x1]
    for a, c in cut_spans(x0, x1, cuts):
        glazing_x(b, g, a, c, y0, y1, z, mod, transoms, **kw)
    for xc, w in doors:
        if x0 < xc < x1:
            door_portal_x(b, g, xc, w, y0, z, door_h, top=y1)


# --------------------------------------------------------------------------- #
# Street network shared by the site, transit and deck builders                 #
# --------------------------------------------------------------------------- #

OUTER_X = 420.0  # the streets run to here (the traffic drawn by the app loops over +-400)
CROSS_X = (-282.5, 282.5)  # cross streets closing the ring around the station block
CROSS_HALF = 5.0
EAST_RAMP_LEN = 70.0  # same as Building.tsx


# River south of the station, crossed by the steel truss bridge of the line.
RIVER = R(-540.0, -480.0, -520.0, 520.0)


def road_rects(L):
    """Asphalt at grade: both station streets, both outer streets and the cross streets between them."""
    wr, er, tra = L['WEST_ROAD'], L['EAST_ROAD'], L['TRA_STATION']
    west = R(-OUTER_X, OUTER_X, wr['z0'], wr['z1'])
    east = R(-OUTER_X, OUTER_X, er['z0'], er['z1'])
    outer_w = R(-OUTER_X, OUTER_X, tra['z0'] - 12.0, tra['z0'])
    outer_e = R(-OUTER_X, OUTER_X, 140.0, 149.0)
    cross = []
    for x in CROSS_X:
        for z0, z1 in ((outer_w['z1'], west['z0']), (west['z1'], east['z0']), (east['z1'], outer_e['z0'])):
            cross.append(R(x - CROSS_HALF, x + CROSS_HALF, z0, z1))
    return west, east, outer_w, outer_e, cross


def ramp_aprons(L):
    """Slip lanes joining the foot of both drop-off ramps to the east street."""
    road, er = L['EAST_DECK_ROAD'], L['EAST_ROAD']
    out = []
    for s in (-1, 1):
        foot = (road['x1'] if s == 1 else road['x0']) + s * EAST_RAMP_LEN
        out.append(R(min(foot - s * 6, foot + s * 30), max(foot - s * 6, foot + s * 30), road['z0'], er['z0']))
    return out


def verge_rects(L):
    """Paved verges continuing the sidewalks beyond the station frontage (clear of the ramps)."""
    out = []
    ws, es, road = L['WEST_SIDEWALK'], L['EAST_SIDEWALK'], L['EAST_DECK_ROAD']
    for sx in (-1, 1):
        a, c = sorted((sx * ws['x1'], sx * 205.0))
        out.append(R(a, c, ws['z0'], ws['z1']))
        out.append(R(a, c, es['z0'], road['z0'] - 0.3))
    return out


# --------------------------------------------------------------------------- #
# Small site furniture                                                         #
# --------------------------------------------------------------------------- #


def tree(b, g, x, z, h=6.0, r=2.0, seed=0, y=0.0):
    """Street tree: tapering trunk with two limbs and a crown of irregular foliage masses."""
    k = (seed * 7919) % 97 / 97.0
    k2 = (seed * 104729) % 89 / 89.0
    h *= 0.85 + 0.3 * k
    r *= 0.8 + 0.3 * k2
    a = k * 6.28
    fork = (x, y + h * 0.42, z)
    b.tube(g, 'Bark', (x, y, z), fork, 0.19, 0.12, n=7)
    crown = (x, y + h * 0.70, z)
    for i in range(3):
        aa = a + i * 2.1
        tip = (x + math.cos(aa) * r * 0.45, y + h * (0.60 + 0.05 * i), z + math.sin(aa) * r * 0.45)
        b.tube(g, 'Bark', fork, tip, 0.09, 0.04, n=5)
    b.ball(g, 'Foliage', crown, r * 0.92, seg=10, rings=7, sy=0.82, jitter=0.16, seed=seed + 1)
    for i in range(4):
        aa = a + i * 1.57 + 0.4
        rr = r * (0.52 + 0.14 * ((seed + i * 3) % 4) / 3.0)
        cy = y + h * (0.60 + 0.07 * ((seed + i) % 3))
        b.ball(g, 'FoliageDark' if i % 2 else 'Foliage',
               (x + math.cos(aa) * r * 0.62, cy, z + math.sin(aa) * r * 0.62), rr, seg=8, rings=6, sy=0.8,
               jitter=0.2, seed=seed * 5 + i + 2)
    b.ball(g, 'FoliageDark', (x - math.cos(a) * r * 0.2, y + h * 0.90, z + math.sin(a) * r * 0.2), r * 0.55, seg=8,
           rings=5, sy=0.75, jitter=0.2, seed=seed + 9)


def shrub(b, g, x, z, r=0.7, y=0.0):
    b.ball(g, 'FoliageDark', (x, y + r * 0.6, z), r, seg=8, rings=5, sy=0.7, jitter=0.15, seed=int(x * 7 + z * 13) % 997)


def street_light(b, g, x, z, toward_z, h=9.0, arm=2.2, y=0.0):
    """Pole with an arm reaching towards the road (toward_z = +1 / -1)."""
    b.tube(g, 'SteelGrey', (x, y, z), (x, y + h, z), 0.11, 0.07, n=6)
    tip = (x, y + h + 0.35, z + toward_z * arm)
    b.tube(g, 'SteelGrey', (x, y + h, z), tip, 0.06, 0.05, n=5)
    b.box(g, 'SteelDark', x - 0.16, x + 0.16, tip[1] - 0.10, tip[1] + 0.04, tip[2] - 0.45, tip[2] + 0.25)
    b.box(g, 'StreetLamp', x - 0.12, x + 0.12, tip[1] - 0.13, tip[1] - 0.10, tip[2] - 0.38, tip[2] + 0.18)


def disc_lamp(b, g, x, z, y=0.0, h=6.2):
    """Plaza lamp: slender pole carrying a flat disc that reflects the light downwards."""
    b.tube(g, 'SteelGrey', (x, y, z), (x, y + h, z), 0.09, 0.06, n=8)
    b.tube(g, 'SteelGrey', (x, y + h, z), (x, y + h + 0.08, z), 1.0, 0.95, n=18, caps=True)
    b.tube(g, 'StreetLamp', (x, y + h - 0.5, z), (x, y + h - 0.38, z), 0.16, 0.2, n=10, caps=True)


def planter(b, g, r, y=0.0, h=0.5, seed=0, with_tree=True):
    """Dark granite planter flaring towards its rim, with ground cover, shrubs and an optional tree."""
    i = 0.32
    b.hexa(g, 'GraniteDark', [(r['x0'] + i, y, r['z0'] + i), (r['x1'] - i, y, r['z0'] + i), (r['x1'] - i, y, r['z1'] - i),
                              (r['x0'] + i, y, r['z1'] - i), (r['x0'], y + h, r['z0']), (r['x1'], y + h, r['z0']),
                              (r['x1'], y + h, r['z1']), (r['x0'], y + h, r['z1'])])
    b.plane(g, 'Foliage', R(r['x0'] + 0.18, r['x1'] - 0.18, r['z0'] + 0.18, r['z1'] - 0.18), y + h + 0.03)
    cx, cz = (r['x0'] + r['x1']) / 2, (r['z0'] + r['z1']) / 2
    if with_tree:
        tree(b, g, cx, cz, 6.2, 2.0, seed=seed + 3, y=y + h)
    hx, hz = (r['x1'] - r['x0']) * 0.3, (r['z1'] - r['z0']) * 0.3
    for dx, dz in ((-hx, -hz), (hx, hz * 0.9), (-hx * 0.9, hz), (hx, -hz)):
        shrub(b, g, cx + dx, cz + dz, 0.5, y + h)


def bollard(b, g, x, z, y=0.0, h=0.8):
    b.tube(g, 'Stainless', (x, y, z), (x, y + h, z), 0.07, 0.07, n=6, caps=True)


def bench_slab(b, g, x0, x1, z0, z1, y=0.0):
    """Simple outdoor granite bench."""
    b.box(g, 'GraniteDark', x0, x1, y + 0.38, y + 0.46, z0, z1)
    for x in (x0 + 0.15, x1 - 0.35):
        b.box(g, 'Concrete', x, x + 0.2, y, y + 0.38, z0 + 0.05, z1 - 0.05)


def zebra_x(b, g, r, y, stripe=0.5, gap=0.5):
    """Zebra crossing over a road running along x: stripes are long in z... walkers cross in z."""
    x = r['x0']
    while x + stripe <= r['x1'] + 1e-6:
        b.box(g, 'MarkWhite', x, x + stripe, y, y + 0.012, r['z0'] + 0.3, r['z1'] - 0.3, skip='y')
        x += stripe + gap


def dashed_line_x(b, g, x0, x1, z, y, w=0.15, dash=4.0, gap=6.0, mat='MarkWhite', cuts=()):
    for a, c in cut_spans(x0, x1, cuts):
        x = a
        while x < c:
            b.box(g, mat, x, min(x + dash, c), y, y + 0.01, z - w / 2, z + w / 2, skip='y')
            x += dash + gap


def solid_line_x(b, g, x0, x1, z, y, w=0.15, mat='MarkWhite', cuts=()):
    for a, c in cut_spans(x0, x1, cuts):
        b.box(g, mat, a, c, y, y + 0.01, z - w / 2, z + w / 2, skip='y')


def seat_row(b, g, x0, x1, z, y, facing, n):
    """Row of n shell seats on a beam; `facing` = +1 / -1 (direction the sitter faces along z)."""
    b.box(g, 'SeatGrey', x0 + 0.1, x1 - 0.1, y + 0.32, y + 0.40, z - 0.05, z + 0.05)
    for x in (x0 + 0.35, x1 - 0.35):
        b.box(g, 'SeatGrey', x - 0.04, x + 0.04, y, y + 0.34, z - 0.22, z + 0.22)
    w = (x1 - x0) / n
    for i in range(n):
        cx = x0 + (i + 0.5) * w
        b.box(g, 'SeatMetal', cx - w * 0.44, cx + w * 0.44, y + 0.40, y + 0.46, z - 0.22, z + 0.24)
        zb = z - facing * 0.22
        b.box(g, 'SeatMetal', cx - w * 0.44, cx + w * 0.44, y + 0.46, y + 0.86, zb - 0.03, zb + 0.03)


__all__ = [n for n in dir() if not n.startswith('_')]
_ = (R, vmul, vnorm)
