"""Site: terrain, roads, plaza, car parks, neighbouring buildings and the open viaduct."""
import math

from sb_core import R, cut_spans, frange, rect_subtract, spread
from sb_parts import RIVER  # noqa: E402
from sb_parts import (CROSS_HALF, CROSS_X, DECK, EAST_RAMP_LEN, G_SITE, RAIL, STATION_X, bench_slab, bollard,
                      dashed_line_x, disc_lamp, planter, ramp_aprons, road_rects, shrub, solid_line_x, street_light, tree, verge_rects,
                      zebra_x)

G = G_SITE


def _rng(seed):
    s = [seed * 2654435761 % 4294967296 or 1]

    def r():
        s[0] = (s[0] * 1664525 + 1013904223) % 4294967296
        return s[0] / 4294967296.0
    return r


# --------------------------------------------------------------------------- #
# Tracks and viaduct                                                           #
# --------------------------------------------------------------------------- #


def track(b, g, z, x0, x1, detailed):
    """Slab track: concrete bed, two rails and (inside the station) fastening blocks."""
    b.box(g, 'Concrete', x0, x1, DECK, DECK + 0.16, z - 1.3, z + 1.3, skip='y')
    gauge = 1.435 / 2 + 0.035
    for s in (-1, 1):
        zc = z + s * gauge
        b.box(g, 'Rail', x0, x1, RAIL - 0.16, RAIL, zc - 0.036, zc + 0.036, skip='y')
        b.box(g, 'Rail', x0, x1, RAIL - 0.19, RAIL - 0.16, zc - 0.075, zc + 0.075, skip='y')
    if detailed:
        x = x0 + 0.3
        while x < x1:
            for s in (-1, 1):
                zc = z + s * gauge
                b.box(g, 'ConcreteDark', x - 0.14, x + 0.14, DECK + 0.16, RAIL - 0.185, zc - 0.32, zc + 0.32, skip='y')
            x += 0.65


def viaduct(b, L):
    ext = L['VIADUCT_EXTENT']
    tracks = L['TRACKS']
    for s in (-1, 1):
        x0, x1 = sorted((s * STATION_X, s * ext))
        # Box girder: deck slab with haunched webs.
        b.box(G, 'Concrete', x0, x1, DECK - 0.5, DECK, -25.5, 25.5)
        b.extrude(G, 'Concrete', [(-21.5, DECK - 0.5), (21.5, DECK - 0.5), (17.5, DECK - 2.2), (-17.5, DECK - 2.2)],
                  'x', x0, x1)
        # Parapets with a noise barrier.
        for sz in (-1, 1):
            z = sz * 25.3
            b.box(G, 'Precast', x0, x1, DECK, DECK + 1.25, z - 0.2, z + 0.2)
            b.box(G, 'SteelGrey', x0, x1, DECK + 1.25, DECK + 1.32, z - 0.07, z + 0.07)
        # Piers every 35 m: twin blade columns under a hammerhead.
        x = STATION_X + 25
        while x <= ext:
            px = s * x
            if RIVER['x0'] + 3 < px < RIVER['x1'] - 3:
                x += 35
                continue
            b.extrude(G, 'Concrete', [(-17.5, DECK - 2.2), (17.5, DECK - 2.2), (15.0, DECK - 4.0), (-15.0, DECK - 4.0)],
                      'x', px - 1.5, px + 1.5)
            for z in (-9.5, 9.5):
                b.extrude(G, 'Concrete', [(px - 1.3, z - 2.6), (px + 1.3, z - 2.6), (px + 1.3, z + 2.6),
                                          (px - 1.3, z + 2.6)], 'y', 0.0, DECK - 4.0, caps=False)
            x += 35
        for t in tracks:
            track(b, G, t['z'], x0, x1, False)
        # Overhead line masts on the open viaduct (portal frames) and the wires.
        x = STATION_X + 30
        while x <= min(ext, 760):
            px = s * x
            for z in (-12.2, 12.2, -24.6, 24.6, 0.0):
                b.box(G, 'SteelDark', px - 0.12, px + 0.12, DECK, DECK + 7.6, z - 0.12, z + 0.12)
            b.box(G, 'SteelDark', px - 0.1, px + 0.1, DECK + 7.3, DECK + 7.6, -24.6, 24.6)
            for t in tracks:
                b.box(G, 'SteelDark', px - 0.04, px + 0.04, RAIL + 5.1, DECK + 7.3, t['z'] - 0.04, t['z'] + 0.04)
            x += 50
        for t in tracks:
            a, c = sorted((s * STATION_X, s * min(ext, 780)))
            b.box(G, 'Black', a, c, RAIL + 5.05, RAIL + 5.08, t['z'] - 0.015, t['z'] + 0.015)
            b.box(G, 'Black', a, c, RAIL + 6.2, RAIL + 6.23, t['z'] - 0.015, t['z'] + 0.015)


def truss_bridge(b, L):
    """Steel through-truss spans carrying the line over the river beyond the south end."""
    x0, x1 = RIVER['x0'] - 5.0, RIVER['x1'] + 5.0
    n = 7
    step = (x1 - x0) / n
    yb, yt = DECK - 0.3, DECK + 12.0
    m = 'TrussBlue'
    planes = (-26.1, 0.0, 26.1)
    for z in planes:
        b.beam(G, m, (x0, yb, z), (x1, yb, z), 0.6, 0.7)
        b.beam(G, m, (x0 + step, yt, z), (x1 - step, yt, z), 0.6, 0.7)
        for i in range(n + 1):
            x = x0 + i * step
            if 0 < i < n:
                b.beam(G, m, (x, yb, z), (x, yt, z), 0.4, 0.4)
            if i < n:
                # Inclined end posts, then diagonals falling towards mid-span.
                up = i == 0 or (i < n - 1 and i >= n / 2)
                a, c = ((x, yb, z), (x + step, yt, z)) if up else ((x, yt, z), (x + step, yb, z))
                b.beam(G, m, a, c, 0.5 if i in (0, n - 1) else 0.36, 0.5 if i in (0, n - 1) else 0.36)
    # Portal and sway frames across the top, with lateral bracing.
    for i in range(1, n):
        x = x0 + i * step
        b.beam(G, m, (x, yt, planes[0]), (x, yt, planes[-1]), 0.4, 0.5)
        if i < n - 1:
            for za, zb in ((planes[0], planes[1]), (planes[1], planes[2])):
                b.beam(G, m, (x, yt, za), (x + step, yt, zb), 0.22, 0.22)
                b.beam(G, m, (x, yt, zb), (x + step, yt, za), 0.22, 0.22)
    # Abutment piers on both banks.
    for x in (x0, x1):
        b.box(G, 'Concrete', x - 1.6, x + 1.6, -1.0, DECK - 2.2, -24.0, 24.0)


# --------------------------------------------------------------------------- #
# Ground surfaces                                                              #
# --------------------------------------------------------------------------- #


def _tra_crossing(L):
    r = L['TRA_STATION']
    cx = (r['x0'] + r['x1']) / 2
    return (cx - 6.2, cx + 6.2)


def terrain(b, L):
    west, east, outer_w, outer_e, cross = road_rects(L)
    hard = [west, east, outer_w, outer_e] + cross + ramp_aprons(L) + verge_rects(L)
    hard += [L['WEST_SIDEWALK'], L['EAST_SIDEWALK'], L['WEST_PLAZA'], L['EAST_PARKING'], L['P1_GARAGE'],
             L['TRA_STATION'], R(-STATION_X, STATION_X, -24, 24), RIVER]
    b.plane(G, 'Water', RIVER, -0.9)
    for x, dx in ((RIVER['x0'], 1), (RIVER['x1'], -1)):
        b.extrude(G, 'Concrete', [(x, -0.02), (x + dx * 2.2, -0.95), (x + dx * 2.2, -1.2), (x, -1.2)],
                  'z', RIVER['z0'], RIVER['z1'])
    for r in rect_subtract(R(-1300, 1300, -520, 520), hard):
        b.plane(G, 'Grass', r, -0.02)
    # Far ring so the horizon is not empty.
    for r in rect_subtract(R(-2600, 2600, -1600, 1600), [R(-1300, 1300, -520, 520)]):
        b.plane(G, 'Grass', r, -0.02)


def roads(b, L):
    west, east, outer_w, outer_e, cross_streets = road_rects(L)
    walks = L['CROSSWALKS']
    junctions = [(x - CROSS_HALF, x + CROSS_HALF) for x in CROSS_X] + [_tra_crossing(L)]
    for r in (west, east, outer_w, outer_e):
        b.plane(G, 'Asphalt', r, 0.0)
        zc = (r['z0'] + r['z1']) / 2
        zebra = [(c['x0'] - 1.2, c['x1'] + 1.2) for c in walks if c['z0'] >= r['z0'] - 0.1 and c['z1'] <= r['z1'] + 0.1]
        cuts = zebra + junctions
        # Double yellow centre line, dashed lane lines, white edge lines.
        for dz in (-0.12, 0.12):
            solid_line_x(b, G, r['x0'], r['x1'], zc + dz, 0.0, 0.1, 'MarkYellow', cuts)
        q = (r['z1'] - r['z0']) / 4
        if q > 3.0:
            for dz in (-q, q):
                dashed_line_x(b, G, r['x0'], r['x1'], zc + dz, 0.0, 0.12, 4.0, 6.0, 'MarkWhite', cuts)
        for z in (r['z0'] + 0.3, r['z1'] - 0.3):
            solid_line_x(b, G, r['x0'], r['x1'], z, 0.0, 0.12, 'MarkWhite', cuts)
        # Stop lines before the crossings.
        for a, c in zebra:
            b.box(G, 'MarkWhite', a - 0.2, a + 0.2, 0.0, 0.01, r['z0'] + 0.4, zc - 0.3, skip='y')
            b.box(G, 'MarkWhite', c - 0.2, c + 0.2, 0.0, 0.01, zc + 0.3, r['z1'] - 0.4, skip='y')
    for c in walks:
        zebra_x(b, G, c, 0.0)
    # Cross streets closing the ring; they pass under the viaduct between its piers.
    for r in cross_streets:
        b.plane(G, 'Asphalt', r, 0.0)
        xc = (r['x0'] + r['x1']) / 2
        b.box(G, 'MarkYellow', xc - 0.06, xc + 0.06, 0.0, 0.01, r['z0'] + 1.5, r['z1'] - 1.5, skip='y')
        for x in (r['x0'] + 0.3, r['x1'] - 0.3):
            b.box(G, 'MarkWhite', x - 0.06, x + 0.06, 0.0, 0.01, r['z0'], r['z1'], skip='y')
    # Slip lanes at the foot of the drop-off ramps.
    for r in ramp_aprons(L):
        b.plane(G, 'Asphalt', r, 0.0)
        b.box(G, 'MarkWhite', r['x0'], r['x1'], 0.0, 0.01, r['z0'] + 0.2, r['z0'] + 0.32, skip='y')


def sidewalks(b, L):
    t = L['BUS_TERMINAL']
    layby = R(t['x0'], t['x1'], t['z0'], -32.0)  # asphalt of the bus bays (drawn with the terminal)
    walks = [(c['x0'], c['x1']) for c in L['CROSSWALKS']]
    for key, road_edge in (('WEST_SIDEWALK', 'z0'), ('EAST_SIDEWALK', 'z1')):
        r = L[key]
        west = road_edge == 'z0'
        for q in rect_subtract(r, [layby] if west else []):
            b.plane(G, 'Paving', q, 0.012)
        z = r[road_edge]
        s = -1 if west else 1
        cuts = walks + ([(t['x0'], t['x1'])] if west else [])
        for a, c in cut_spans(r['x0'], r['x1'], cuts):
            b.box(G, 'Kerb', a, c, 0.0, 0.11, min(z, z + s * 0.2), max(z, z + s * 0.2))
        # Tactile guide strip along the kerb.
        zt = z - s * 0.9
        for a, c in cut_spans(r['x0'], r['x1'], [(t['x0'], t['x1'])] if west else []):
            b.box(G, 'Tactile', a, c, 0.012, 0.022, zt - 0.2, zt + 0.2, skip='y')
    # Plaza kerb along the west road.
    p = L['WEST_PLAZA']
    for a, c in cut_spans(p['x0'], p['x1'], walks):
        b.box(G, 'Kerb', a, c, 0.0, 0.11, p['z1'] - 0.2, p['z1'])
    for r in verge_rects(L):
        b.plane(G, 'Paving', r, 0.012)


def plaza(b, L):
    p = L['WEST_PLAZA']
    b.plane(G, 'Paving', p, 0.012)
    # Darker paving bands forming a grid.
    for x in frange(p['x0'] + 10, p['x1'] - 10, 20):
        b.box(G, 'PavingDark', x - 0.6, x + 0.6, 0.012, 0.02, p['z0'], p['z1'], skip='y')
    for z in (p['z0'] + 9, (p['z0'] + p['z1']) / 2, p['z1'] - 9):
        b.box(G, 'PavingDark', p['x0'], p['x1'], 0.012, 0.021, z - 0.6, z + 0.6, skip='y')
    # Planters with trees.
    for i, r in enumerate(L['PLANTERS']):
        planter(b, G, r, 0.0, 0.5, seed=i)
    # Bike docks.
    for r in L['BIKE_DOCKS']:
        b.rbox(G, 'SteelDark', r, 0.0, 0.08)
        for x in frange(r['x0'] + 0.5, r['x1'] - 0.5, 1.0):
            zc = (r['z0'] + r['z1']) / 2
            b.box(G, 'Stainless', x - 0.04, x + 0.04, 0.08, 0.85, zc - 0.5, zc - 0.42)
            b.box(G, 'Stainless', x - 0.04, x + 0.04, 0.08, 0.85, zc + 0.42, zc + 0.5)
            b.box(G, 'Stainless', x - 0.04, x + 0.04, 0.78, 0.85, zc - 0.5, zc + 0.5)
        b.box(G, 'SignDark', r['x1'] + 0.3, r['x1'] + 0.75, 0.0, 1.6, r['z0'] + 0.4, r['z1'] - 0.4)
    # Flag poles and bollards along the road.
    for x in (-9.0, -6.0, 6.0, 9.0):
        b.tube(G, 'Stainless', (x, 0, -78.0), (x, 11.0, -78.0), 0.07, 0.045, n=6, caps=True)
    cuts = [(c['x0'] - 0.5, c['x1'] + 0.5) for c in L['CROSSWALKS']]
    for a, c in cut_spans(p['x0'] + 2, p['x1'] - 2, cuts):
        for x in spread(a, c, 4.0):
            bollard(b, G, x, p['z1'] - 0.9)
    # Granite benches and plaza lights.
    for x in (-55, -25, 25, 55, 85):
        bench_slab(b, G, x - 1.2, x + 1.2, -76.6, -76.0)
    for x in frange(p['x0'] + 15, p['x1'] - 15, 30):
        for z in (-90.0, -58.0):
            disc_lamp(b, G, x, z)
    # Tree rows framing the plaza.
    k = 100
    for x in frange(p['x0'] + 5, p['x1'] - 5, 12):
        if abs(x) < 12:
            continue
        tree(b, G, x, p['z0'] + 2.5, 8.0, 2.8, seed=k)
        k += 1


def parking(b, L):
    p = L['EAST_PARKING']
    b.plane(G, 'Asphalt', p, 0.0)
    for r in L['PARKING_ROWS']:
        zc = (r['z0'] + r['z1']) / 2
        b.box(G, 'MarkWhite', r['x0'], r['x1'], 0.0, 0.01, zc - 0.06, zc + 0.06, skip='y')
        for x in frange(r['x0'], r['x1'], 2.75):
            b.box(G, 'MarkWhite', x - 0.06, x + 0.06, 0.0, 0.01, r['z0'], r['z1'], skip='y')
        # Wheel stops.
        for x in frange(r['x0'] + 1.375, r['x1'] - 1.0, 2.75):
            for s in (-1, 1):
                b.box(G, 'Kerb', x - 0.9, x + 0.9, 0.0, 0.1, zc + s * 0.7 - 0.08, zc + s * 0.7 + 0.08)
    # Solar canopies over every double row (butterfly section on a centre line of posts).
    for r in L['PARKING_ROWS']:
        zc = (r['z0'] + r['z1']) / 2
        za, zb = r['z0'] + 0.35, r['z1'] - 0.35
        for zo in (za, zb):
            b.extrude(G, 'SolarPanel', [(zc, 3.34), (zo, 4.04), (zo, 4.10), (zc, 3.40)] if zo > zc else
                      [(zo, 4.04), (zc, 3.34), (zc, 3.40), (zo, 4.10)], 'x', r['x0'] - 0.2, r['x1'] + 0.2)
            b.box(G, 'SteelWhite', r['x0'] - 0.25, r['x1'] + 0.25, 3.98, 4.12, zo - 0.06, zo + 0.06)
            b.box(G, 'SteelWhite', r['x0'] - 0.2, r['x1'] + 0.2, 3.5, 3.62, (zc + zo) / 2 - 0.05, (zc + zo) / 2 + 0.05)
        b.box(G, 'SteelGrey', r['x0'] - 0.25, r['x1'] + 0.25, 3.2, 3.36, zc - 0.12, zc + 0.12)
        for x in frange(r['x0'], r['x1'], 8.25):
            b.box(G, 'SteelWhite', x - 0.11, x + 0.11, 0.0, 3.3, zc - 0.11, zc + 0.11)
            for zo in (za, zb):
                b.beam(G, 'SteelWhite', (x, 3.22, zc), (x, 3.94, zo), 0.14, 0.2)
    # Perimeter kerb, hedge and lights.
    for (x0, x1, z0, z1) in ((p['x0'], p['x1'], p['z1'], p['z1'] + 0.25), (p['x1'], p['x1'] + 0.25, p['z0'], p['z1'])):
        b.box(G, 'Kerb', x0, x1, 0.0, 0.14, z0, z1)
    k = 300
    for x in frange(p['x0'] + 4, p['x1'] - 2, 9):
        tree(b, G, x, p['z1'] + 3.0, 7.0, 2.4, seed=k)
        k += 1
    for z in frange(p['z0'] + 6, p['z1'] - 2, 9):
        tree(b, G, p['x1'] + 3.0, z, 7.0, 2.4, seed=k)
        k += 1
    for x in (90.0,):
        for z in (65.5, 84.5):
            b.tube(G, 'SteelGrey', (x, 0, z), (x, 10.0, z), 0.12, 0.08, n=6)
            for dx in (-1.6, 1.6):
                b.box(G, 'SteelDark', x + dx - 0.5, x + dx + 0.5, 9.9, 10.05, z - 0.2, z + 0.2)
                b.box(G, 'StreetLamp', x + dx - 0.42, x + dx + 0.42, 9.86, 9.9, z - 0.15, z + 0.15)


def garage(b, L):
    """Multi-storey car park P1: three decks plus the roof deck (y = 14), open sides with spandrels."""
    g = L['P1_GARAGE']
    floors = [0.0, 3.5, 7.0, 10.5, 14.0]
    doors = [(fb['x0'], fb['x1']) for fb in L['FOOTBRIDGES']]
    b.plane(G, 'Asphalt', g, 0.0)
    for i, y in enumerate(floors):
        if i > 0:
            b.rbox(G, 'GarageConcrete', g, y - 0.45, y)
            # Stall lines on each deck.
            for z in frange(g['z0'] + 6, g['z1'] - 6, 18):
                for x in frange(g['x0'] + 5, g['x1'] - 5, 2.75):
                    b.box(G, 'MarkWhite', x - 0.05, x + 0.05, y, y + 0.01, z - 5.0, z + 5.0, skip='y')
        # Spandrel walls around the deck.
        if i > 0:
            top = y + 1.15
            for a, c in cut_spans(g['x0'], g['x1'], doors if abs(y - 7.0) < 0.01 else []):
                b.box(G, 'GarageConcrete', a, c, y - 0.45, top, g['z0'] - 0.18, g['z0'])
            b.box(G, 'GarageConcrete', g['x0'], g['x1'], y - 0.45, top, g['z1'], g['z1'] + 0.18)
            b.box(G, 'GarageConcrete', g['x0'] - 0.18, g['x0'], y - 0.45, top, g['z0'], g['z1'])
            b.box(G, 'GarageConcrete', g['x1'], g['x1'] + 0.18, y - 0.45, top, g['z0'], g['z1'])
    # Columns.
    for x in spread(g['x0'] + 0.4, g['x1'] - 0.4, 10.0):
        for z in spread(g['z0'] + 0.4, g['z1'] - 0.4, 12.0):
            b.box(G, 'Concrete', x - 0.4, x + 0.4, 0.0, floors[-1] - 0.45, z - 0.4, z + 0.4, skip='yY')
    # Stair / lift cores at two corners, one of them glazed.
    for (x0, x1, z0, z1) in ((g['x0'] - 5.5, g['x0'], g['z0'] + 2, g['z0'] + 9), (g['x1'], g['x1'] + 5.5, g['z1'] - 9, g['z1'] - 2)):
        b.box(G, 'WallWhite', x0, x1, 0.0, floors[-1] + 3.2, z0, z1)
        b.box(G, 'GlassDark', x0 - 0.03, x1 + 0.03, 1.0, floors[-1] + 2.4, z0 + 2.2, z1 - 2.2)
        b.box(G, 'SteelDark', x0 - 0.2, x1 + 0.2, floors[-1] + 3.2, floors[-1] + 3.45, z0 - 0.2, z1 + 0.2)
    # Helical-style straight ramps along the far side.
    for i in range(len(floors) - 1):
        y0, y1 = floors[i], floors[i + 1]
        x0 = g['x0'] + 12 + (i % 2) * 6
        x1 = x0 + 34
        za, zb = g['z1'] + 0.2, g['z1'] + 6.2
        if i % 2:
            x0, x1 = x1, x0
        b.hexa(G, 'GarageConcrete', [(x0, y0 - 0.35, za), (x1, y1 - 0.35, za), (x1, y1 - 0.35, zb), (x0, y0 - 0.35, zb),
                                     (x0, y0, za), (x1, y1, za), (x1, y1, zb), (x0, y0, zb)])
        b.hexa(G, 'GarageConcrete', [(x0, y0, zb), (x1, y1, zb), (x1, y1, zb + 0.18), (x0, y0, zb + 0.18),
                                     (x0, y0 + 1.0, zb), (x1, y1 + 1.0, zb), (x1, y1 + 1.0, zb + 0.18),
                                     (x0, y0 + 1.0, zb + 0.18)])
    # Roof deck light poles.
    for x in spread(g['x0'] + 15, g['x1'] - 15, 28.0):
        zc = (g['z0'] + g['z1']) / 2
        b.tube(G, 'SteelGrey', (x, floors[-1], zc), (x, floors[-1] + 6.0, zc), 0.09, 0.07, n=6)
        b.box(G, 'StreetLamp', x - 0.5, x + 0.5, floors[-1] + 6.0, floors[-1] + 6.08, zc - 0.2, zc + 0.2)
    # Entrance sign band facing the road.
    b.box(G, 'SignBlue', g['x0'] + 40, g['x0'] + 70, 11.9, 13.3, g['z0'] - 0.45, g['z0'] - 0.2)


def city(b, L):
    """Neighbouring blocks with window textures; the first entry is the TRA station (built separately)."""
    lo, hi = _tra_crossing(L)
    for i, bd in enumerate(L['BUILDINGS'][1:]):
        r = bd['r']
        if r['x0'] < hi + 1 and r['x1'] > lo - 1:
            continue  # the TRA line passes here
        h = bd['h']
        m = 'City%d' % (i % 4)
        # Round the height to whole floors so the window rows end cleanly.
        floors = max(2, int(round(h / 3.2)))
        h = floors * 3.2
        for (a, c, zc, n) in ((r['x0'], r['x1'], r['z0'], (0, 0, -1)), (r['x0'], r['x1'], r['z1'], (0, 0, 1))):
            w = c - a
            b.poly(G, m, [(a, 0, zc), (c, 0, zc), (c, h, zc), (a, h, zc)], n,
                   uvs=[(0, 0), (round(w / 12.0 * 6) / 6.0, 0), (round(w / 12.0 * 6) / 6.0, floors / 3.0), (0, floors / 3.0)])
        for (a, c, xc, n) in ((r['z0'], r['z1'], r['x0'], (-1, 0, 0)), (r['z0'], r['z1'], r['x1'], (1, 0, 0))):
            w = c - a
            b.poly(G, m, [(xc, 0, a), (xc, 0, c), (xc, h, c), (xc, h, a)], n,
                   uvs=[(0, 0), (round(w / 12.0 * 6) / 6.0, 0), (round(w / 12.0 * 6) / 6.0, floors / 3.0), (0, floors / 3.0)])
        b.plane(G, 'CityRoof', r, h)
        # Parapet and roof-top plant.
        for (x0, x1, z0, z1) in ((r['x0'], r['x1'], r['z0'], r['z0'] + 0.3), (r['x0'], r['x1'], r['z1'] - 0.3, r['z1']),
                                 (r['x0'], r['x0'] + 0.3, r['z0'], r['z1']), (r['x1'] - 0.3, r['x1'], r['z0'], r['z1'])):
            b.box(G, 'CityRoof', x0, x1, h, h + 0.9, z0, z1, skip='y')
        rr = _rng(i + 5)
        for _k in range(2):
            cx = r['x0'] + (r['x1'] - r['x0']) * (0.25 + 0.5 * rr())
            cz = r['z0'] + (r['z1'] - r['z0']) * (0.25 + 0.5 * rr())
            b.box(G, 'SteelGrey', cx - 2.2, cx + 2.2, h, h + 1.8 + rr() * 1.5, cz - 1.6, cz + 1.6, skip='y')


def lights(b, L):
    """Street lights, except where a deck, ramp, canopy, crossing or junction takes the kerb."""
    road = L['EAST_DECK_ROAD']
    blocked = [L['WEST_DECK'], L['EAST_DECK'], L['BUS_TERMINAL'], L['TRA_STATION'],
               R(road['x0'] - EAST_RAMP_LEN, road['x1'] + EAST_RAMP_LEN, road['z0'], road['z1'])]
    blocked += list(L['RAIL_CORRIDOR']) + list(L['FOOTBRIDGES']) + list(L['CROSSWALKS']) + ramp_aprons(L)
    lo, hi = _tra_crossing(L)
    m = 1.2
    for s in L['STREET_LIGHTS']:
        x, z = s['x'], s['z']
        if any(r['x0'] - m < x < r['x1'] + m and r['z0'] - m < z < r['z1'] + m for r in blocked):
            continue
        if lo - 3 < x < hi + 3 or any(abs(x - cx) < CROSS_HALF + 2 for cx in CROSS_X):
            continue
        # The arm reaches over the street the pole stands beside.
        mid = -43.0 if z < 0 else 41.0
        street_light(b, G, x, z, 1 if mid > z else -1)
    # The outer streets get their own rows.
    west, east, outer_w, outer_e, _cross = road_rects(L)
    tra = L['TRA_STATION']
    for r, side in ((outer_w, 1), (outer_e, -1)):
        z = r['z1'] + 0.6 if side == 1 else r['z0'] - 0.6
        for x in frange(-390.0, 390.0, 40.0):
            if lo - 4 < x < hi + 4 or any(abs(x - cx) < CROSS_HALF + 2 for cx in CROSS_X):
                continue
            if side == 1 and tra['x0'] - 2 < x < tra['x1'] + 2:
                continue
            street_light(b, G, x, z, -side)


def roadside_trees(b, L):
    lo, hi = _tra_crossing(L)
    k = 500

    def free(x):
        return not (lo - 6 < x < hi + 6) and not any(abs(x - cx) < CROSS_HALF + 4 for cx in CROSS_X)

    for x in frange(-400, 400, 18):
        if abs(x) < 135:
            continue
        if free(x):
            tree(b, G, x, -53.5, 7.5, 2.6, seed=k)
        if free(x + 4):
            tree(b, G, x + 4, 49.5, 7.5, 2.6, seed=k + 1)
        k += 2
    for x in frange(-128, -100, 14):
        tree(b, G, x, 49.0, 7.0, 2.4, seed=k)
        k += 1
    # Rows along the outer streets, on the side facing the station block.
    west, east, outer_w, outer_e, _cross = road_rects(L)
    tra = L['TRA_STATION']
    for x in frange(-390, 390, 22):
        if free(x) and not (tra['x0'] - 4 < x < tra['x1'] + 4) and not (-140 < x < 140):
            tree(b, G, x, outer_w['z1'] + 3.0, 8.0, 2.8, seed=k)
        if free(x + 9) and not (-100 < x + 9 < 135):
            tree(b, G, x + 9, outer_e['z0'] - 3.0, 8.0, 2.8, seed=k + 1)
        k += 2


def build(b, L):
    terrain(b, L)
    roads(b, L)
    sidewalks(b, L)
    plaza(b, L)
    parking(b, L)
    garage(b, L)
    city(b, L)
    lights(b, L)
    roadside_trees(b, L)
    viaduct(b, L)
    truss_bridge(b, L)


_ = (math, shrub, bench_slab, bollard, spread)
