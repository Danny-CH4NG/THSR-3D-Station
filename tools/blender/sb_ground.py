"""1F: lobbies, piers, bus terminal, taxi stand and the flights up to the concourse."""
from sb_core import R, cut_spans, frange, rect_subtract, spread
from sb_banks import Frame, bank
from sb_parts import (G_CONC, G_GROUND, SLAB1, STATION_X, door_portal_x, glazing_x, glazing_z, seat_row)

G = G_GROUND
LOBBY_H = 6.0


def floors(b, L):
    ls, ln = L['LOBBY_SOUTH'], L['LOBBY_NORTH']
    bank_zone = R(-17, 17, 16.6, 24)
    for r in (ls, ln, bank_zone):
        b.plane(G, 'GraniteFloor', r, 0.014)
    inside = R(-STATION_X, STATION_X, -24, 24)
    for r in rect_subtract(inside, [ls, ln, bank_zone]):
        b.plane(G, 'Concrete', r, 0.006)
    # Parking bays for scooters under the viaduct ends.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 84.0, sx * 166.0))
        for z in (-16.0, 0.0, 16.0):
            for x in frange(x0 + 2, x1 - 2, 1.0):
                b.box(G, 'MarkWhite', x - 0.03, x + 0.03, 0.006, 0.014, z - 1.0, z + 1.0, skip='y')
            b.box(G, 'MarkWhite', x0 + 2, x1 - 2, 0.006, 0.014, z - 0.03, z + 0.03, skip='y')


def piers(b, L):
    for p in L['GROUND_PIERS']:
        h = p['size'] / 2
        if p['kind'] == 'station':
            # Tall rectangular concrete piers with a recessed base.
            b.box(G, 'Concrete', p['x'] - h, p['x'] + h, 0.0, SLAB1, p['z'] - h, p['z'] + h, skip='yY')
            b.box(G, 'GraniteDark', p['x'] - h - 0.04, p['x'] + h + 0.04, 0.0, 0.35, p['z'] - h - 0.04, p['z'] + h + 0.04,
                  skip='y')
        else:
            b.vcyl(G, 'Concrete', p['x'], p['z'], h, 0.0, SLAB1 - 0.5, n=12, caps=False)
            b.box(G, 'Concrete', p['x'] - h - 0.25, p['x'] + h + 0.25, SLAB1 - 0.5, SLAB1, p['z'] - h - 0.25, p['z'] + h + 0.25)
    # Outer piers under the platforms where the ground level is open.
    for sx in (-1, 1):
        for x in frange(100, 160, 20):
            for z in (-21.5, 21.5):
                b.box(G, 'Concrete', sx * x - 0.7, sx * x + 0.7, 0.0, SLAB1, z - 0.7, z + 0.7, skip='yY')


def lobby_walls(b, L):
    ls, ln = L['LOBBY_SOUTH'], L['LOBBY_NORTH']
    # Glazed long walls with automatic doors.
    for w in L['GROUND_WALLS']:
        z = (w['z0'] + w['z1']) / 2
        glazing_x(b, G, w['x0'], w['x1'], 0.0, LOBBY_H, z, 2.5, (2.9,), 'GlassClear')
        b.box(G, 'GraniteDark', w['x0'], w['x1'], 0.0, 0.3, z - 0.12, z + 0.12)
    for d in L['GROUND_DOORS']:
        door_portal_x(b, G, d['x'], d['width'], 0.0, d['wall'] * 24.0, 2.8, top=LOBBY_H)
    # Bank zone between the lobbies: glazed towards the east.
    glazing_x(b, G, -17, 17, 0.0, LOBBY_H, 24.0, 2.5, (2.9,), 'GlassClear')
    # Fascia between the lobby glazing and the concourse slab.
    for (x0, x1, z) in ((ls['x0'], ln['x1'], 24.0), (ls['x0'], ls['x1'], -24.0)):
        b.box(G, 'Precast', x0, x1, LOBBY_H, SLAB1, z - 0.15, z + 0.15)
    # Solid end walls of the lobbies.
    b.box(G, 'WallBeige', ls['x0'] - 0.3, ls['x0'], 0.0, SLAB1, ls['z0'], ls['z1'])
    b.box(G, 'WallBeige', ln['x1'], ln['x1'] + 0.3, 0.0, SLAB1, ln['z0'], ln['z1'])
    # Back-of-house blocks: the central core and the service block west of the north lobby.
    core = R(-17, 17, -24, 16.6)
    service = R(17, 80.3, -24, 2)
    for r in (core, service):
        b.rbox(G, 'GraniteDark', r, 0.0, SLAB1, skip='yY')
    # Louvres and service doors on the outside faces.
    for x in frange(-12, 12, 8):
        b.box(G, 'Louvre', x - 2.5, x + 2.5, 3.2, 5.4, -24.08, -24.0)
    for x in frange(24, 74, 10):
        b.box(G, 'Louvre', x - 3.0, x + 3.0, 3.2, 5.4, -24.08, -24.0)
        b.box(G, 'SteelGrey', x - 0.9, x + 0.9, 0.0, 2.3, -24.06, -24.0)
    # Shop fronts let into the core on the lobby sides.
    for (x, z0, z1, s) in ((-17.0, -20.0, -8.0, -1), (-17.0, -4.0, 8.0, -1), (17.0, 4.0, 14.0, 1)):
        b.box(G, 'ShopGlow', x + s * 0.02, x + s * 0.06, 0.4, 3.0, z0, z1)
        b.box(G, 'SignDark', x + s * 0.02, x + s * 0.10, 3.0, 3.7, z0, z1)
        glazing_z(b, G, z0, z1, 0.0, 3.0, x + s * 0.14, 2.0, (), 'GlassClear')


def lobby_interior(b, L):
    ls, ln = L['LOBBY_SOUTH'], L['LOBBY_NORTH']
    # South lobby (bus hall): seating along the far end wall and an information counter.
    for z in frange(-18, 18, 6):
        if abs(abs(z) - 8) < 1.5:
            continue
        seat_row(b, G, ls['x0'] + 0.5, ls['x0'] + 0.5 + 3.0, z, 0.0, 1, 4)
    b.box(G, 'CounterTop', ls['x0'] + 5.0, ls['x0'] + 8.0, 0.0, 1.05, -1.2, 1.2)
    b.box(G, 'SignBlue', ls['x0'] + 5.0, ls['x0'] + 8.0, 1.05, 1.12, -1.2, 1.2)
    b.box(G, 'Screen', ls['x0'] + 0.32, ls['x0'] + 0.4, 2.6, 4.4, -6.0, 6.0)
    # North lobby: seating along the inner wall, vending machines at the end.
    for x in frange(26, 72, 6):
        if abs(x % 20) < 2 or abs(x % 20 - 20) < 2:
            continue
        seat_row(b, G, x - 1.5, x + 1.5, ln['z0'] + 0.6, 0.0, 1, 4)
    for z in frange(6, 18, 1.3):
        b.box(G, 'MachineBlue', ln['x1'] - 0.95, ln['x1'] - 0.05, 0.0, 1.9, z - 0.5, z + 0.5)
        b.box(G, 'Screen', ln['x1'] - 0.98, ln['x1'] - 0.95, 0.9, 1.6, z - 0.35, z + 0.35)
    # Lobby ceilings with light strips (hidden together with the concourse in the cut-away views).
    for r in (ls, ln, R(-17, 17, 16.6, 24)):
        b.plane(G_CONC, 'CeilingPanel', r, LOBBY_H, up=False)
        for x in frange(r['x0'] + 4, r['x1'] - 4, 8):
            for z in spread(r['z0'] + 3, r['z1'] - 3, 7.0):
                b.box(G_CONC, 'LightPanel', x - 2.2, x + 2.2, LOBBY_H - 0.03, LOBBY_H - 0.005, z - 0.14, z + 0.14, skip='Y')


def bus_terminal(b, L):
    t = L['BUS_TERMINAL']
    # Lay-by with the bays, kerb and bay markings.
    b.plane(G, 'Asphalt', R(t['x0'], t['x1'], t['z0'], -32.0), 0.016)
    b.box(G, 'Kerb', t['x0'], t['x1'], 0.0, 0.11, -32.0, -31.8)
    for s in L['BUS_STALLS']:
        for x in (s['x0'] - 0.3, s['x1'] + 0.3):
            b.box(G, 'MarkYellow', x - 0.07, x + 0.07, 0.016, 0.026, s['z0'] - 0.6, s['z1'] + 0.1, skip='y')
    # Canopy: steel frames cantilevering from columns next to the facade.
    doors = [(d['x'] - d['width'] / 2 - 0.4, d['x'] + d['width'] / 2 + 0.4) for d in L['GROUND_DOORS'] if d['wall'] == -1]
    top = 4.7
    b.box(G, 'RoofEdge', t['x0'], t['x1'], top, top + 0.16, -32.6, -24.3)
    b.box(G, 'SteelWhite', t['x0'], t['x1'], top - 0.28, top, -32.6, -32.4)
    for a, c in cut_spans(t['x0'] + 1, t['x1'] - 1, doors):
        for x in spread(a + 0.4, c - 0.4, 7.0):
            b.box(G, 'SteelWhite', x - 0.14, x + 0.14, 0.0, top, -24.72, -24.44)
            b.beam(G, 'SteelWhite', (x, top - 0.18, -24.6), (x, top - 0.18, -32.5), 0.16, 0.34)
            b.tube(G, 'SteelWhite', (x, 2.6, -24.6), (x, top - 0.3, -29.0), 0.05, n=6)
    for x in frange(t['x0'] + 4, t['x1'] - 4, 6.5):
        b.box(G, 'LightPanel', x - 1.5, x + 1.5, top - 0.03, top - 0.002, -29.2, -28.9, skip='Y')
    # Bay totems and waiting benches.
    for i, bay in enumerate(L['BUS_BAYS']):
        x = bay['x']
        b.box(G, 'SignDark', x - 0.3, x + 0.3, 0.0, 2.7, -31.6, -31.45)
        b.box(G, 'SignOrange', x - 0.3, x + 0.3, 2.2, 2.7, -31.62, -31.43)
        seat_row(b, G, x + 5.3, x + 7.7, -25.2, 0.0, -1, 4)


def taxi_stand(b, L):
    """Taxi rank: a glazed shelter over the waiting line on the sidewalk; the cabs queue in the kerb lane."""
    t = L['TAXI_STAND']
    top = 3.75
    b.box(G, 'RoofEdge', t['x0'], t['x1'], top, top + 0.14, t['z0'] - 0.4, t['z1'] + 0.6)
    b.box(G, 'SteelWhite', t['x0'], t['x1'], top - 0.22, top, t['z1'] + 0.3, t['z1'] + 0.5)
    for x in spread(t['x0'] + 0.6, t['x1'] - 0.6, 6.0):
        b.box(G, 'SteelWhite', x - 0.08, x + 0.08, 0.0, top, t['z1'] + 0.32, t['z1'] + 0.48, skip='yY')
        b.beam(G, 'SteelWhite', (x, top - 0.12, t['z1'] + 0.4), (x, top - 0.12, t['z0'] - 0.3), 0.1, 0.2)
    for x in frange(t['x0'] + 5, t['x1'] - 5, 8.0):
        b.box(G, 'LightPanel', x - 1.2, x + 1.2, top - 0.03, top - 0.002, t['z0'] + 1.6, t['z0'] + 1.85, skip='Y')
    # Queue rails along the kerb side, open at the head of the line.
    zr = t['z1'] + 0.05
    for a, c in ((t['x0'] + 1.0, t['x0'] + 14.0), (t['x0'] + 16.0, t['x1'] - 3.0)):
        b.box(G, 'Stainless', a, c, 0.95, 1.0, zr - 0.025, zr + 0.025)
        for x in spread(a, c, 2.0):
            b.box(G, 'Stainless', x - 0.025, x + 0.025, 0.0, 0.95, zr - 0.025, zr + 0.025, skip='yY')
    # Totem at the head of the stand.
    b.box(G, 'SignDark', t['x1'] - 1.6, t['x1'] - 1.1, 0.0, 2.8, zr - 0.08, zr + 0.08)
    b.box(G, 'SignYellow', t['x1'] - 1.62, t['x1'] - 1.08, 2.2, 2.8, zr - 0.1, zr + 0.1)


def flights(b, L):
    level_y = L['LEVEL_Y']
    for k in L['BANKS']:
        if k['lower'] != 0:
            continue
        f = bank(b, G, k, level_y)
        if k['outdoor']:
            _grand_stair_canopy(b, k, f)


def _grand_stair_canopy(b, k, f):
    """Glass canopy on white steel portal frames following the slope of the outdoor flight."""
    half = k['width'] / 2 + 0.45
    hgt = 3.3
    stations = spread(-1.0, f.run + 1.0, 3.6)
    tops = []
    for u in stations:
        y = f.surf(u)
        lo = [f.p(u, y if u > 0 else f.y0, -half), f.p(u, y if u > 0 else f.y0, half)]
        hi = [f.p(u, y + hgt, -half), f.p(u, y + hgt, half)]
        for a, c in zip(lo, hi):
            b.tube(G, 'SteelWhite', (a[0], f.y0 if u <= 0 else a[1] - 0.0, a[2]), c, 0.09, n=8)
        b.tube(G, 'SteelWhite', hi[0], hi[1], 0.09, n=8)
        tops.append(hi)
        # Granite plinths under the posts.
        for a in lo:
            if a[1] < f.y0 + 0.2:
                b.box(G, 'GraniteDark', a[0] - 0.3, a[0] + 0.3, f.y0, f.y0 + 0.5, a[2] - 0.3, a[2] + 0.3)
    for i in range(len(tops) - 1):
        a0, a1 = tops[i]
        c0, c1 = tops[i + 1]
        up = (0, 0.12, 0)
        b.poly(G, 'GlassRoof', [(a0[0], a0[1] + 0.12, a0[2]), (a1[0], a1[1] + 0.12, a1[2]),
                                (c1[0], c1[1] + 0.12, c1[2]), (c0[0], c0[1] + 0.12, c0[2])])
        b.tube(G, 'SteelWhite', a0, c0, 0.07, n=6)
        b.tube(G, 'SteelWhite', a1, c1, 0.07, n=6)
        _ = up
    # The flight is carried by piers on the plaza; close the sides below the stair with granite walls.
    for w in (-k['width'] / 2 - 0.02, k['width'] / 2 + 0.02):
        b.poly(G, 'GraniteDark', [f.p(1.2, f.y0, w), f.p(f.run + 1.2, f.y0, w), f.p(f.run + 1.2, f.y1 - 1.2, w)])


def build(b, L):
    floors(b, L)
    piers(b, L)
    lobby_walls(b, L)
    lobby_interior(b, L)
    bus_terminal(b, L)
    taxi_stand(b, L)
    flights(b, L)


_ = (Frame,)
