"""3F: track deck, tracks, island platforms and their fittings."""
from sb_core import R, frange, rect_subtract, spread
from sb_banks import opening_rails
from sb_parts import CEIL, DECK, G_PLAT, RAIL, STATION_X, Y2
from sb_site import track

G = G_PLAT
WALL_Z = 5.55  # partition wall between the inner stopping tracks and the through tracks


def deck(b, L):
    holes = [g['slabOpening'] for k, g in zip(L['BANKS'], L['BANK_GEOMETRY']) if k['upper'] == 2]
    holes += [e['shaft'] for e in L['ELEVATORS']]
    for r in rect_subtract(R(-STATION_X, STATION_X, -25.5, 25.5), holes):
        b.rbox(G, 'SlabUnder', r, CEIL, DECK)
    for t in L['TRACKS']:
        track(b, G, t['z'], -STATION_X, STATION_X, t['stops'])
    # Drainage channels between the tracks.
    for z in (0.0,):
        b.box(G, 'ConcreteDark', -STATION_X, STATION_X, DECK, DECK + 0.05, z - 0.25, z + 0.25, skip='y')


def platforms(b, L):
    x0, x1 = L['PLATFORM_X0'], L['PLATFORM_X1']
    bank_holes = [g['slabOpening'] for k, g in zip(L['BANKS'], L['BANK_GEOMETRY']) if k['upper'] == 2]
    holes = bank_holes + [e['shaft'] for e in L['ELEVATORS']]
    edges = {e['id']: e for e in L['TRACK_EDGES']}
    for isl in L['ISLANDS']:
        full = R(x0, x1, isl['z0'], isl['z1'])
        body = R(x0, x1, isl['z0'] + 0.35, isl['z1'] - 0.35)
        for r in rect_subtract(body, holes):
            b.rbox(G, 'Concrete', r, DECK, Y2 - 0.16, skip='yY')
        for r in rect_subtract(full, holes):
            b.rbox(G, 'Concrete', r, Y2 - 0.16, Y2 - 0.002, skip='Y')
            b.plane(G, 'PlatformTile', r, Y2)
        # End fences and service steps.
        for x, s in ((x0, -1), (x1, 1)):
            b.box(G, 'SteelGrey', min(x, x + s * 0.06), max(x, x + s * 0.06), Y2, Y2 + 1.3, isl['z0'] + 0.3, isl['z1'] - 0.3)
            b.box(G, 'SignYellow', min(x, x - s * 0.02), max(x, x - s * 0.02), Y2 + 0.7, Y2 + 1.1, isl['center'] - 1.5, isl['center'] + 1.5)
            b.box(G, 'Concrete', min(x, x + s * 9), max(x, x + s * 9), DECK, DECK + 0.9, isl['center'] - 0.9, isl['center'] + 0.9)
    # Edge markings: white edge line, yellow tactile strip, red safety line.
    for e in L['TRACK_EDGES']:
        z = e['edgeZ']
        s = -e['side']  # inward direction (towards the middle of the island)
        b.box(G, 'MarkWhite', x0, x1, Y2, Y2 + 0.006, min(z, z + s * 0.12), max(z, z + s * 0.12), skip='y')
        b.box(G, 'Tactile', x0, x1, Y2, Y2 + 0.012, min(z + s * 0.55, z + s * 0.95), max(z + s * 0.55, z + s * 0.95), skip='y')
        b.box(G, 'MarkRed', x0, x1, Y2, Y2 + 0.006, min(z + s * 1.02, z + s * 1.10), max(z + s * 1.02, z + s * 1.10), skip='y')
        b.box(G, 'MarkRed', x0, x1, Y2, Y2 + 0.006, min(z + s * 2.30, z + s * 2.36), max(z + s * 2.30, z + s * 2.36), skip='y')
    # Orange queue lines and door marks at every train door.
    off = L['DOOR_QUEUE']['lineOffset']
    for d in L['DOOR_LINES']:
        e = edges[d['track']]
        z = e['edgeZ']
        s = -e['side']
        za, zb = sorted((z + s * 1.2, d['z1'] + (d['z1'] - d['z0']) * 0.15))
        if any(h['x0'] - 0.4 < d['x'] < h['x1'] + 0.4 and h['z0'] - 0.2 < (za + zb) / 2 < h['z1'] + 0.2 for h in holes):
            continue
        for dx in (-off, off):
            b.box(G, 'MarkOrange', d['x'] + dx - 0.05, d['x'] + dx + 0.05, Y2, Y2 + 0.007, za, zb, skip='y')
            # Arrow heads pointing to the door.
            for k in range(3):
                zz = za + (zb - za) * (0.2 + 0.3 * k)
                b.box(G, 'MarkOrange', d['x'] + dx - 0.22, d['x'] + dx + 0.22, Y2, Y2 + 0.007, zz - 0.04, zz + 0.04, skip='y')
        zq0, zq1 = sorted((z + s * 0.16, z + s * 0.5))
        b.box(G, 'MarkOrange', d['x'] - 0.75, d['x'] + 0.75, Y2, Y2 + 0.007, zq0, zq1, skip='y')
    # Tiled equipment cores.
    for c in L['PLATFORM_CORES']:
        b.rbox(G, 'WallTile', c, Y2, Y2 + 2.75, skip='y')
        b.rbox(G, 'PanelDarkGrey', c, Y2 + 2.75, Y2 + 2.95, pad=0.15)
        zc = (c['z0'] + c['z1']) / 2
        b.box(G, 'SteelGrey', c['x1'], c['x1'] + 0.03, Y2, Y2 + 2.1, zc - 0.5, zc + 0.5)
        # Pair of slate-blue platform totems against both ends of the core (the text is drawn by the app).
        for xa, xb in ((c['x0'] - 0.26, c['x0'] - 0.02), (c['x1'] + 0.02, c['x1'] + 0.26)):
            for dz in (-0.8, 0.8):
                b.box(G, 'SignSlate', xa, xb, Y2, Y2 + 3.4, zc + dz - 0.42, zc + dz + 0.42)
                b.box(G, 'SignGreen', xa - 0.005, xb + 0.005, Y2 + 2.86, Y2 + 2.92, zc + dz - 0.36, zc + dz + 0.36)
    # Glass enclosures around the stair / escalator openings.
    for k, g in zip(L['BANKS'], L['BANK_GEOMETRY']):
        if k['upper'] == 2:
            opening_rails(b, G, g['slabOpening'], k, Y2, full_height=True)


def partition_walls(b, L):
    """Concrete walls with a raking glass band beside the through tracks."""
    for s in (-1, 1):
        z = s * WALL_Z
        b.box(G, 'Precast', -STATION_X, STATION_X, DECK, DECK + 2.6, z - 0.15, z + 0.15)
        top = DECK + 2.6
        zo = s * (WALL_Z - 0.75)
        b.poly(G, 'GlassClear', [(-STATION_X, top, z), (STATION_X, top, z), (STATION_X, top + 1.7, zo), (-STATION_X, top + 1.7, zo)])
        for x in spread(-STATION_X + 0.5, STATION_X - 0.5, 5.0):
            b.beam(G, 'SteelGrey', (x, top, z), (x, top + 1.7, zo), 0.08, 0.1)
        b.beam(G, 'SteelGrey', (-STATION_X, top + 1.7, zo), (STATION_X, top + 1.7, zo), 0.1, 0.1)


def edge_beams(b, L, roof_bottom):
    """Dark blue box beams above the platform edges with lights and car number plates."""
    x0, x1 = L['PLATFORM_X0'], L['PLATFORM_X1']
    y = Y2 + 3.3
    for e in L['TRACK_EDGES']:
        s = -e['side']
        z = e['edgeZ'] + s * 0.45
        b.box(G, 'SteelBlue', x0, x1, y, y + 0.45, z - 0.25, z + 0.25)
        b.box(G, 'LightPanel', x0 + 1, x1 - 1, y - 0.03, y - 0.002, z - 0.09, z + 0.09, skip='Y')
        for x in frange(x0 + 4, x1 - 4, 10.0):
            b.tube(G, 'SteelWhite', (x, y + 0.45, z), (x, roof_bottom(x, z), z), 0.045, n=6)
        for d in L['DOORS']:
            b.box(G, 'SignBlue', d['x'] - 0.28, d['x'] + 0.28, y - 0.42, y - 0.06, z - 0.03, z + 0.03)
            b.box(G, 'SignOrange', d['x'] - 0.62, d['x'] - 0.32, y - 0.36, y - 0.12, z - 0.03, z + 0.03)
    # Pendant light bars over the middle of each platform.
    for isl in L['ISLANDS']:
        z = isl['center']
        for x in frange(x0 + 8, x1 - 8, 12.0):
            b.box(G, 'SteelDark', x - 1.3, x + 1.3, Y2 + 4.6, Y2 + 4.7, z - 0.1, z + 0.1)
            b.box(G, 'LightPanel', x - 1.2, x + 1.2, Y2 + 4.57, Y2 + 4.6, z - 0.07, z + 0.07, skip='Y')
            for dx in (-1.1, 1.1):
                b.tube(G, 'SteelWhite', (x + dx, Y2 + 4.7, z), (x + dx, roof_bottom(x + dx, z), z), 0.02, n=4)


def overhead_line(b, L, roof_bottom):
    for t in L['TRACKS']:
        z = t['z']
        b.box(G, 'Black', -STATION_X, STATION_X, RAIL + 5.05, RAIL + 5.08, z - 0.015, z + 0.015)
        b.box(G, 'Black', -STATION_X, STATION_X, RAIL + 6.2, RAIL + 6.23, z - 0.015, z + 0.015)
        for x in frange(-150, 150, 25.0):
            yb = roof_bottom(x, z) if abs(z) > 6.5 else RAIL + 8.6
            b.box(G, 'SteelDark', x - 0.05, x + 0.05, RAIL + 6.2, yb, z + 0.55, z + 0.65)
            b.beam(G, 'SteelDark', (x, RAIL + 6.3, z + 0.6), (x, RAIL + 6.22, z), 0.05, 0.05)
            b.beam(G, 'SteelDark', (x, RAIL + 5.9, z + 0.6), (x, RAIL + 5.1, z), 0.04, 0.04)
            for dx in frange(-10, 10, 5.0):
                b.box(G, 'Black', x + dx - 0.008, x + dx + 0.008, RAIL + 5.08, RAIL + 6.2, z - 0.008, z + 0.008, skip='yY')
    # Portal beams over the through tracks carrying their drop tubes.
    for x in frange(-150, 150, 25.0):
        b.box(G, 'SteelDark', x - 0.08, x + 0.08, RAIL + 8.4, RAIL + 8.6, -WALL_Z, WALL_Z)
        for s in (-1, 1):
            b.box(G, 'SteelDark', x - 0.08, x + 0.08, DECK + 2.6, RAIL + 8.6, s * WALL_Z - 0.08, s * WALL_Z + 0.08)


def build(b, L, roof_bottom):
    deck(b, L)
    platforms(b, L)
    partition_walls(b, L)
    edge_beams(b, L, roof_bottom)
    overhead_line(b, L, roof_bottom)
