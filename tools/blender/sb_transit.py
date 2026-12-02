"""Neighbouring transit: TRA Xinwuri station with its at-grade line, the elevated MRT terminus, city bus stops.

The MRT geometry must stay in step with src/render/station/Transfers.tsx, which animates the trains
(track centre lines, deck height, stopping position).
"""
from sb_core import R, cut_spans, frange, spread
from sb_parts import G_SITE, glazing_x, glazing_z, road_rects

G = G_SITE

# Same numbers as Transfers.tsx.
MRT_STREET_W = 12.0
MRT_DECK = 11.0
MRT_REACH = 360.0


def mrt_frame(L):
    tra = L['TRA_STATION']
    mz = tra['z0'] - MRT_STREET_W - 10.0
    sx0, sx1 = tra['x0'] + 4.0, tra['x1'] + 15.0
    stop = (sx0 + sx1) / 2
    return {'z': mz, 'tracks': (mz - 2.0, mz + 2.0), 'sx0': sx0, 'sx1': sx1, 'stop': stop,
            'vx0': stop - MRT_REACH - 30.0, 'vx1': sx1 + 3.0, 'zn': mz + 7.5, 'zf': mz - 7.5}


def tra_station(b, L):
    """TRA Xinwuri station: a glazed hall with a barrel roof spanning two at-grade tracks."""
    r = L['TRA_STATION']
    cx = (r['x0'] + r['x1']) / 2
    h = 13.0
    b.rbox(G, 'Concrete', r, 0.0, 0.05, skip='y')
    b.box(G, 'WallBeige', r['x0'], r['x1'], 6.2, 7.0, r['z0'], r['z1'])
    for x in spread(r['x0'] + 1.5, r['x1'] - 1.5, 11.0):
        for z in spread(r['z0'] + 1.5, r['z1'] - 1.5, 13.0):
            b.box(G, 'Concrete', x - 0.6, x + 0.6, 0.05, 6.2, z - 0.6, z + 0.6, skip='yY')
    glazing_x(b, G, r['x0'], r['x1'], 7.0, h, r['z0'], 3.0, (9.6,), 'GlassGreen')
    glazing_x(b, G, r['x0'], r['x1'], 7.0, h, r['z1'], 3.0, (9.6,), 'GlassGreen')
    glazing_z(b, G, r['z0'], r['z1'], 7.0, h, r['x0'], 3.0, (9.6,), 'GlassGreen')
    # East wall: solid with the opening of the transfer walkway.
    cz0, cz1 = L['RAIL_BRIDGE']['z0'], L['RAIL_BRIDGE']['z1']
    b.box(G, 'WallBeige', r['x1'] - 0.3, r['x1'], 7.0, h, r['z0'], cz0)
    b.box(G, 'WallBeige', r['x1'] - 0.3, r['x1'], 7.0, h, cz1, r['z1'])
    b.box(G, 'WallBeige', r['x1'] - 0.3, r['x1'], 10.2, h, cz0, cz1)
    # Barrel roof.
    n = 12
    half = (r['x1'] - r['x0']) / 2 + 3.0
    for i in range(n):
        a0 = -1 + 2 * i / n
        a1 = -1 + 2 * (i + 1) / n
        x0, x1 = cx + a0 * half, cx + a1 * half
        y0 = h + 3.2 * (1 - a0 * a0)
        y1 = h + 3.2 * (1 - a1 * a1)
        b.hexa(G, 'TraRoof', [(x0, y0, r['z0'] - 3), (x1, y1, r['z0'] - 3), (x1, y1, r['z1'] + 3), (x0, y0, r['z1'] + 3),
                              (x0, y0 + 0.3, r['z0'] - 3), (x1, y1 + 0.3, r['z0'] - 3), (x1, y1 + 0.3, r['z1'] + 3),
                              (x0, y0 + 0.3, r['z1'] + 3)])
    for z in (r['z0'], r['z1']):
        pts = [(cx + (-1 + 2 * i / n) * half, h + 3.2 * (1 - (-1 + 2 * i / n) ** 2), z) for i in range(n + 1)]
        b.poly(G, 'GlassGreen', pts + [(cx + half, h, z), (cx - half, h, z)])
    # At-grade double track along z; it crosses the streets on level crossings.
    west, east, outer_w, outer_e, _cross = road_rects(L)
    cuts = sorted((q['z0'], q['z1']) for q in (west, east, outer_w, outer_e))
    for xt in (cx - 3.2, cx + 3.2):
        for a, c in cut_spans(-330.0, 330.0, cuts):
            b.box(G, 'ConcreteDark', xt - 1.7, xt + 1.7, 0.0, 0.1, a, c, skip='y')
            for s in (-1, 1):
                b.box(G, 'Rail', xt + s * 0.75 - 0.04, xt + s * 0.75 + 0.04, 0.1, 0.24, a, c, skip='y')
        for a, c in cuts:
            for s in (-1, 1):
                b.box(G, 'Rail', xt + s * 0.75 - 0.05, xt + s * 0.75 + 0.05, 0.0, 0.022, a, c, skip='y')
    for a, c in cuts:
        # Stop lines and crossing signals on both approaches.
        for sx in (-1, 1):
            x = cx + sx * 6.4
            b.box(G, 'MarkWhite', x - 0.2, x + 0.2, 0.0, 0.012, a + 0.4, c - 0.4, skip='y')
            z = a - 0.7 if sx < 0 else c + 0.7
            b.tube(G, 'SteelDark', (x, 0, z), (x, 4.0, z), 0.07, n=6)
            b.box(G, 'SignYellow', x - 0.06, x + 0.06, 3.2, 3.9, z - 0.45, z + 0.45)
            b.box(G, 'MarkRed', x - 0.09, x + 0.09, 2.5, 2.8, z - 0.4, z - 0.1)
            b.box(G, 'MarkRed', x - 0.09, x + 0.09, 2.5, 2.8, z + 0.1, z + 0.4)
            # Raised barrier arm.
            zz = z + (0.5 if sx < 0 else -0.5)
            b.box(G, 'SteelDark', x - 0.2, x + 0.2, 0.0, 1.1, zz - 0.2, zz + 0.2)
            b.beam(G, 'MarkYellow', (x, 1.0, zz), (x, 5.2, zz + (1.2 if sx < 0 else -1.2)), 0.08, 0.1)
    # Side platforms between the outer street and the west street, under the hall.
    pz0, pz1 = r['z0'] + 1.0, west['z0'] - 2.0
    for s in (-1, 1):
        xp = cx + s * 7.4
        b.box(G, 'Concrete', xp - 2.2, xp + 2.2, 0.0, 1.0, pz0, pz1)
        b.box(G, 'Tactile', xp - s * 1.7 - 0.2, xp - s * 1.7 + 0.2, 1.0, 1.012, pz0, pz1, skip='y')
        b.box(G, 'MarkWhite', xp - s * 2.15 - 0.05, xp - s * 2.15 + 0.05, 1.0, 1.008, pz0, pz1, skip='y')
        # Canopy on the open part beyond the hall.
        z0, z1 = r['z1'] + 3.5, pz1
        if z1 - z0 > 1.0:
            b.box(G, 'TraRoof', xp - 2.6, xp + 2.6, 4.4, 4.55, z0, z1)
            for z in (z0 + 0.5, z1 - 0.5):
                b.box(G, 'SteelWhite', xp + s * 1.6 - 0.1, xp + s * 1.6 + 0.1, 1.0, 4.4, z - 0.1, z + 0.1, skip='yY')
    # Overhead line masts along the open line.
    for z in frange(-320.0, 320.0, 40.0):
        if any(a - 4 < z < c + 4 for a, c in cuts) or r['z0'] - 4 < z < r['z1'] + 4 or abs(z) < 30 or -135 < z < -110:
            continue
        for s in (-1, 1):
            x = cx + s * 5.4
            b.box(G, 'SteelDark', x - 0.1, x + 0.1, 0.0, 6.6, z - 0.1, z + 0.1, skip='y')
        b.box(G, 'SteelDark', cx - 5.4, cx + 5.4, 6.3, 6.5, z - 0.08, z + 0.08)
    # Name band (text is drawn by the app).
    b.box(G, 'SignBlue', r['x1'] + 0.02, r['x1'] + 0.12, 11.0, 12.6, r['z0'] + 3, cz0 - 2)


def mrt(b, L):
    """Elevated MRT Green Line terminus beside the TRA station, with the viaduct arriving from the south."""
    f = mrt_frame(L)
    tra = L['TRA_STATION']
    mz, deck = f['z'], MRT_DECK
    vx0, vx1, sx0, sx1, stop, zn, zf = f['vx0'], f['vx1'], f['sx0'], f['sx1'], f['stop'], f['zn'], f['zf']
    # Viaduct: trapezoidal box girder with parapets and a walkway cable trough.
    b.extrude(G, 'Concrete', [(mz - 4.5, deck), (mz + 4.5, deck), (mz + 4.5, deck - 0.35), (mz + 2.6, deck - 1.6),
                              (mz - 2.6, deck - 1.6), (mz - 4.5, deck - 0.35)], 'x', vx0, vx1)
    for s in (-1, 1):
        z = mz + s * 4.35
        b.box(G, 'Precast', vx0, vx1, deck, deck + 1.1, z - 0.15, z + 0.15)
        b.box(G, 'SteelGrey', vx0, vx1, deck + 1.1, deck + 1.16, z - 0.05, z + 0.05)
    b.box(G, 'ConcreteDark', vx1 - 0.5, vx1, deck, deck + 1.6, mz - 4.5, mz + 4.5)
    x = sx0 - 27.0
    while x > vx0:
        b.vcyl(G, 'Concrete', x, mz, 1.05, 0.0, deck - 2.9, n=16, caps=False)
        b.extrude(G, 'Concrete', [(mz - 3.0, deck - 1.6), (mz + 3.0, deck - 1.6), (mz + 1.15, deck - 2.9),
                                  (mz - 1.15, deck - 2.9)], 'x', x - 1.1, x + 1.1)
        x -= 30.0
    for z in f['tracks']:
        b.box(G, 'ConcreteDark', vx0, vx1 - 0.5, deck, deck + 0.25, z - 1.3, z + 1.3, skip='y')
        for s in (-1, 1):
            b.box(G, 'Rail', vx0, vx1 - 0.5, deck + 0.25, deck + 0.4, z + s * 0.73 - 0.035, z + s * 0.73 + 0.035, skip='y')
        # Power rail beside each track.
        zr = z + (1.15 if z > mz else -1.15)
        b.box(G, 'SignYellow', vx0, vx1 - 1.0, deck + 0.3, deck + 0.42, zr - 0.05, zr + 0.05)
    # Station: concourse under the tracks, side platforms above, arched roof.
    fl = 7.0
    for xx in (sx0 + 4.0, stop, sx1 - 4.0):
        for z in (zf, zn):
            b.box(G, 'Concrete', xx - 0.55, xx + 0.55, 0.0, fl - 0.5, z - 0.55, z + 0.55, skip='yY')
        b.box(G, 'Concrete', xx - 0.6, xx + 0.6, fl - 1.3, fl - 0.5, zf - 1.0, zn + 1.0)
    conc = R(sx0, sx1, zf - 1.0, zn + 1.0)
    b.rbox(G, 'SlabUnder', conc, fl - 0.5, fl - 0.004, skip='Y')
    b.plane(G, 'GraniteFloor', conc, fl)
    b.rbox(G, 'SlabUnder', conc, deck - 1.6, deck - 0.4)
    link0, link1 = stop - 4.0, stop + 4.0
    glazing_x(b, G, sx0, sx1, fl, deck - 1.6, zf - 1.0, 2.9, (), 'GlassGreen')
    glazing_x(b, G, sx0, link0, fl, deck - 1.6, zn + 1.0, 2.9, (), 'GlassGreen')
    glazing_x(b, G, link1, sx1, fl, deck - 1.6, zn + 1.0, 2.9, (), 'GlassGreen')
    for xx in (sx0, sx1):
        glazing_z(b, G, zf - 1.0, zn + 1.0, fl, deck - 1.6, xx, 2.9, (), 'GlassGreen')
    # Fare gates and a ticket machine block inside the concourse (static).
    for i in range(5):
        gx = stop + 12.0 + i * 1.1
        b.box(G, 'Stainless', gx - 0.12, gx + 0.12, fl, fl + 1.0, mz - 0.8, mz + 0.8)
    b.box(G, 'MachineBlue', stop - 16.0, stop - 12.0, fl, fl + 1.9, zf - 0.6, zf)
    for xx in frange(sx0 + 6.0, sx1 - 6.0, 9.0):
        b.box(G, 'LightPanel', xx - 2.0, xx + 2.0, deck - 1.63, deck - 1.602, mz - 0.15, mz + 0.15, skip='Y')
    top = deck + 1.1
    for za, zb in ((zf, f['tracks'][0] - 1.5), (f['tracks'][1] + 1.5, zn)):
        far = za < mz
        b.box(G, 'Concrete', sx0 + 2.0, sx1 - 2.0, deck - 0.4, top - 0.002, za, zb, skip='Y')
        b.plane(G, 'PlatformTile', R(sx0 + 2.0, sx1 - 2.0, za, zb), top)
        edge = zb if far else za
        s = -1 if far else 1
        b.box(G, 'Tactile', sx0 + 2.0, sx1 - 2.0, top, top + 0.012, min(edge + s * 0.35, edge + s * 0.7),
              max(edge + s * 0.35, edge + s * 0.7), skip='y')
        # Half-height platform screen doors.
        ze = edge + s * 0.12
        b.box(G, 'Stainless', sx0 + 5.0, sx1 - 5.0, top, top + 0.12, ze - 0.05, ze + 0.05)
        b.box(G, 'GlassClear', sx0 + 5.0, sx1 - 5.0, top + 0.12, top + 1.4, ze - 0.02, ze + 0.02)
        b.box(G, 'Stainless', sx0 + 5.0, sx1 - 5.0, top + 1.4, top + 1.5, ze - 0.06, ze + 0.06)
        for xx in frange(sx0 + 5.0, sx1 - 5.0, 5.5):
            b.box(G, 'Stainless', xx - 0.09, xx + 0.09, top, top + 1.5, ze - 0.07, ze + 0.07)
        # Outer glazed wall and roof columns.
        zo = za if far else zb
        glazing_x(b, G, sx0 + 2.0, sx1 - 2.0, top, top + 3.2, zo, 3.0, (top + 1.1,), 'GlassGreen')
        for xx in spread(sx0 + 3.0, sx1 - 3.0, 9.0):
            b.tube(G, 'SteelWhite', (xx, top, zo - s * 0.35), (xx, deck + 6.5, zo - s * 0.35), 0.16, n=10)
        # Benches and a platform sign blade.
        for xx in (stop - 14.0, stop + 14.0):
            b.box(G, 'SeatGrey', xx - 1.6, xx + 1.6, top + 0.4, top + 0.47, zo - s * 1.0 - 0.22, zo - s * 1.0 + 0.22)
            for dx in (-1.3, 1.3):
                b.box(G, 'SeatGrey', xx + dx - 0.04, xx + dx + 0.04, top, top + 0.4, zo - s * 1.0 - 0.18, zo - s * 1.0 + 0.18)
        b.box(G, 'SignDark', stop - 2.4, stop + 2.4, top + 2.6, top + 3.2, (za + zb) / 2 - 0.05, (za + zb) / 2 + 0.05)
        b.box(G, 'SignGreen', stop - 2.4, stop + 2.4, top + 3.2, top + 3.3, (za + zb) / 2 - 0.06, (za + zb) / 2 + 0.06)
    # Arched roof across the tracks (barrel along x) on steel ribs.
    n = 10
    half = (zn - zf) / 2 + 1.5
    y_eave, rise = deck + 6.5, 1.7
    x0r, x1r = sx0 - 1.0, sx1 + 1.0
    for i in range(n):
        a0 = -1 + 2 * i / n
        a1 = -1 + 2 * (i + 1) / n
        z0, z1 = mz + a0 * half, mz + a1 * half
        y0 = y_eave + rise * (1 - a0 * a0)
        y1 = y_eave + rise * (1 - a1 * a1)
        mat = 'GlassRoof' if i in (4, 5) else 'TraRoof'
        b.hexa(G, mat, [(x0r, y0, z0), (x1r, y0, z0), (x1r, y1, z1), (x0r, y1, z1),
                        (x0r, y0 + 0.22, z0), (x1r, y0 + 0.22, z0), (x1r, y1 + 0.22, z1), (x0r, y1 + 0.22, z1)])
    for xx in spread(sx0 + 3.0, sx1 - 3.0, 9.0):
        for i in range(n):
            a0 = -1 + 2 * i / n
            a1 = -1 + 2 * (i + 1) / n
            b.tube(G, 'SteelWhite', (xx, y_eave + rise * (1 - a0 * a0) - 0.12, mz + a0 * half),
                   (xx, y_eave + rise * (1 - a1 * a1) - 0.12, mz + a1 * half), 0.11, n=6)
    for s in (-1, 1):
        b.box(G, 'RoofEdge', x0r, x1r, y_eave - 0.25, y_eave + 0.3, mz + s * half - 0.12, mz + s * half + 0.12)
    # Backing panel for the station name facing the TRA station (text is drawn by the app).
    b.box(G, 'SignDark', stop - 6.3, stop + 6.3, deck + 4.6, deck + 6.4, zn + 1.5, zn + 1.72)
    # Enclosed link bridge over the street to the TRA station hall.
    link = R(link0, link1, zn + 1.0, tra['z0'])
    b.rbox(G, 'SteelWhite', link, fl - 0.55, fl - 0.004, skip='Y')
    b.plane(G, 'GraniteFloor', link, fl)
    for xx in (link0, link1):
        glazing_z(b, G, link['z0'], link['z1'], fl, fl + 2.9, xx, 2.4, (fl + 1.1,), 'GlassClear')
    b.rbox(G, 'RoofEdge', link, fl + 2.9, fl + 3.15, pad=0.3)
    b.box(G, 'LightPanel', stop - 0.12, stop + 0.12, fl + 2.87, fl + 2.898, link['z0'] + 1.5, link['z1'] - 1.5, skip='Y')
    # Street stair and lift tower on the far side of the station.
    sx = stop + 14.0
    b.box(G, 'WallWhite', sx, sx + 3.2, 0.0, fl + 3.0, zf - 4.4, zf - 1.0)
    b.box(G, 'GlassDark', sx + 0.4, sx + 2.8, 0.4, fl + 2.4, zf - 4.44, zf - 4.4)
    x_a, x_b = sx - 13.0, sx
    b.hexa(G, 'Concrete', [(x_a, -0.3, zf - 3.6), (x_b, fl - 0.5, zf - 3.6), (x_b, fl - 0.5, zf - 1.2), (x_a, -0.3, zf - 1.2),
                           (x_a, 0.0, zf - 3.6), (x_b, fl, zf - 3.6), (x_b, fl, zf - 1.2), (x_a, 0.0, zf - 1.2)])
    steps = 40
    for i in range(steps):
        xa = x_a + (x_b - x_a) * i / steps
        xb = x_a + (x_b - x_a) * (i + 1) / steps
        yy = fl * (i + 1) / steps
        b.box(G, 'StairTread', xa, xb, yy - fl / steps, yy, zf - 3.5, zf - 1.3, skip='y')
    for z in (zf - 3.6, zf - 1.2):
        b.beam(G, 'Stainless', (x_a, 1.0, z), (x_b, fl + 1.0, z), 0.06, 0.06)
        for i in range(0, steps + 1, 5):
            xx = x_a + (x_b - x_a) * i / steps
            yy = fl * i / steps
            b.box(G, 'Stainless', xx - 0.025, xx + 0.025, yy, yy + 1.0, z - 0.025, z + 0.025, skip='yY')
    b.box(G, 'RoofEdge', x_a - 0.5, x_b + 3.6, fl + 3.0, fl + 3.2, zf - 4.6, zf - 0.9)


def bus_stops(b, L):
    """City bus shelters at the east kerb (where the lay-by passengers wait)."""
    for p in L['PORTALS']:
        if p['tag'] != 'layby':
            continue
        x, z = p['p']['x'], p['p']['z']
        kerb = 1 if z >= 0 else -1
        zb = z - kerb * 0.85
        b.box(G, 'RoofEdge', x - 3.1, x + 3.1, 2.6, 2.72, z - 1.0, z + 1.0)
        b.box(G, 'GlassClear', x - 2.9, x + 2.9, 0.25, 2.3, zb - 0.02, zb + 0.02)
        for dx in (-2.9, 0.0, 2.9):
            b.box(G, 'SteelGrey', x + dx - 0.05, x + dx + 0.05, 0.0, 2.6, zb - 0.05, zb + 0.05, skip='yY')
        b.box(G, 'SeatGrey', x - 2.2, x + 0.6, 0.42, 0.48, zb + kerb * 0.2, zb + kerb * 0.55)
        for dx in (-2.0, 0.4):
            b.box(G, 'SeatGrey', x + dx - 0.03, x + dx + 0.03, 0.0, 0.42, zb + kerb * 0.25, zb + kerb * 0.5)
        # Stop pole with the route panel.
        zp = z + kerb * 0.75
        b.tube(G, 'SteelDark', (x + 3.4, 0, zp), (x + 3.4, 2.6, zp), 0.045, n=6)
        b.box(G, 'SignBlue', x + 3.36, x + 3.44, 1.7, 2.5, zp - 0.3, zp + 0.3)
        b.box(G, 'Screen', x + 1.2, x + 2.6, 1.5, 2.1, zb + kerb * 0.03, zb + kerb * 0.06)


def build(b, L):
    tra_station(b, L)
    mrt(b, L)
    bus_stops(b, L)
