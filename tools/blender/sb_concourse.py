"""2F: concourse slab and interior, exit decks, drop-off road, footbridges and the transfer walkway."""
import math

from sb_core import R, cut_spans, frange, rect_subtract, spread
from sb_banks import bank, elevator_shaft, opening_rails
from sb_parts import (EAST_RAMP_LEN, disc_lamp, planter, street_light, CEIL, G_CEIL, G_CONC, G_GROUND, SLAB1, STATION_X, Y1, balustrade, door_portal_x, glass_x,
                      glass_z, glazing_x, glazing_z)

G = G_CONC


def _openings(L, prefix=None, upper=None):
    out = []
    for k, geo in zip(L['BANKS'], L['BANK_GEOMETRY']):
        if prefix and not k['id'].startswith(prefix):
            continue
        if upper is not None and k['upper'] != upper:
            continue
        out.append(geo['slabOpening'])
    return out


# --------------------------------------------------------------------------- #
# Slab, walls                                                                  #
# --------------------------------------------------------------------------- #


def slab(b, L):
    box = L['CONCOURSE_BOX']
    holes = _openings(L, 'G')
    for r in rect_subtract(box, holes):
        b.rbox(G, 'SlabUnder', r, SLAB1, Y1 - 0.004, skip='Y')
        b.plane(G, 'GraniteFloor', r, Y1)
    # Back-of-house blocks at both ends of the concourse level.
    for (x0, x1) in ((-STATION_X, box['x0']), (box['x1'], STATION_X)):
        b.box(G, 'SlabUnder', x0, x1, SLAB1, Y1, -24.9, 24.9)
        b.box(G, 'WallBeige', x0, x1, Y1, CEIL, -24.75, 24.75, skip='yY')
        for sz in (-1, 1):
            z = sz * 24.9
            b.box(G, 'GraniteDark', x0, x1, Y1, CEIL, min(z, z - sz * 0.15), max(z, z - sz * 0.15))
            for x in spread(x0 + 4, x1 - 4, 9.0):
                b.box(G, 'Louvre', x - 2.6, x + 2.6, Y1 + 2.4, Y1 + 4.4, z, z + sz * 0.06)
    # Service doors in the end walls.
    for x, s in ((box['x0'], 1), (box['x1'], -1)):
        for z in (-6.0, 6.0):
            b.box(G, 'SteelGrey', x, x + s * 0.05, Y1, Y1 + 2.2, z - 0.9, z + 0.9)


def facade(b, L):
    """Concourse facade: green glazing, a finely gridded glass wall at each door, dark granite blocks beside it."""
    doors = L['DOORWAYS']
    top = CEIL - 0.9
    for w in L['FACADE_WALLS']:
        z = (w['z0'] + w['z1']) / 2
        side = 1 if z > 0 else -1
        near = [d for d in doors if d['wall'] == side]
        stone = []
        for d in near:
            for lo, hi in ((d['x'] - 13.0, d['x'] - 7.0), (d['x'] + 7.0, d['x'] + 13.0)):
                lo, hi = max(lo, w['x0']), min(hi, w['x1'])
                if hi - lo > 1.0:
                    stone.append((lo, hi))
        for lo, hi in stone:
            b.box(G, 'GraniteDark', lo, hi, Y1, CEIL, z - 0.3, z + 0.3)
            # Recessed louvre panel high on the block, as on the real walls.
            b.box(G, 'PanelDarkGrey', lo + 1.2, hi - 1.2, Y1 + 3.3, Y1 + 3.9, z + side * 0.3, z + side * 0.33)
        for lo, hi in cut_spans(w['x0'], w['x1'], stone):
            bay = any(abs((lo + hi) / 2 - d['x']) < 9.0 for d in near)
            if bay:
                glazing_x(b, G, lo, hi, Y1, top, z, 1.45, (Y1 + 1.45, Y1 + 2.9, Y1 + 4.35), 'GlassGreen', depth=0.2)
            else:
                glazing_x(b, G, lo, hi, Y1, top, z, 2.5, (Y1 + 2.9, Y1 + 4.2), 'GlassGreen', depth=0.2)
            b.box(G, 'GraniteDark', lo, hi, Y1, Y1 + 0.25, z - 0.14, z + 0.14)
        # Dark sloping eave above the glazing, under the precast band.
        zf = z + side * 0.15
        b.extrude(G, 'PanelDarkGrey', [(zf - side * 0.4, top), (zf + side * 1.9, top + 0.35), (zf + side * 1.9, top + 0.6),
                                       (zf - side * 0.4, CEIL + 0.1)], 'x', w['x0'], w['x1'])
    for d in doors:
        door_portal_x(b, G, d['x'], d['width'], Y1, d['wall'] * 25.0, 2.9, top=top, glass='GlassGreen')
        z = d['wall'] * 25.0
        zf = z + d['wall'] * 0.15
        b.extrude(G, 'PanelDarkGrey', [(zf - d['wall'] * 0.4, top), (zf + d['wall'] * 1.9, top + 0.35),
                                       (zf + d['wall'] * 1.9, top + 0.6), (zf - d['wall'] * 0.4, CEIL + 0.1)], 'x',
                  d['x'] - d['width'] / 2, d['x'] + d['width'] / 2)


# --------------------------------------------------------------------------- #
# Interior                                                                     #
# --------------------------------------------------------------------------- #


def columns(b, L):
    h = L['CONCOURSE_COLUMN_SIZE'] / 2
    for c in L['CONCOURSE_COLUMNS']:
        b.box(G, 'GraniteDark', c['x'] - h, c['x'] + h, Y1, CEIL, c['z'] - h, c['z'] + h, skip='yY')
        b.box(G, 'Stainless', c['x'] - h - 0.02, c['x'] + h + 0.02, Y1, Y1 + 0.16, c['z'] - h - 0.02, c['z'] + h + 0.02, skip='y')


def gates(b, L):
    cab = L['GATE_CABINET']
    half = cab['length'] / 2
    for arr in L['GATE_CABINETS']:
        x = arr['x']
        for z in arr['z']:
            w = cab['width'] / 2
            b.box(G, 'MachineGrey', x - half, x + half, Y1, Y1 + cab['height'] - 0.06, z - w, z + w, skip='y')
            b.box(G, 'SignDark', x - half - 0.02, x + half + 0.02, Y1 + cab['height'] - 0.06, Y1 + cab['height'], z - w - 0.02,
                  z + w + 0.02)
            for s in (-1, 1):
                b.box(G, 'Screen', x + s * (half - 0.5), x + s * (half - 0.2), Y1 + cab['height'], Y1 + cab['height'] + 0.012,
                      z - w * 0.6, z + w * 0.6, skip='y')
    for fnc in L['PAID_FENCES']:
        if fnc['x1'] - fnc['x0'] > fnc['z1'] - fnc['z0']:
            z = (fnc['z0'] + fnc['z1']) / 2
            balustrade(b, G, (fnc['x0'], Y1, z), (fnc['x1'], Y1, z), 1.3, post_step=2.0)
        else:
            x = (fnc['x0'] + fnc['x1']) / 2
            balustrade(b, G, (x, Y1, fnc['z0']), (x, Y1, fnc['z1']), 1.3, post_step=2.0)
    for d in L['SERVICE_DESKS']:
        b.rbox(G, 'MachineBlue', d, Y1, Y1 + 1.0, skip='y')
        b.rbox(G, 'CounterTop', d, Y1 + 1.0, Y1 + 1.06, pad=0.05)
        for (x, z) in ((d['x0'], d['z0']), (d['x1'], d['z0']), (d['x1'], d['z1']), (d['x0'], d['z1'])):
            b.box(G, 'Stainless', x - 0.04, x + 0.04, Y1 + 1.06, Y1 + 2.3, z - 0.04, z + 0.04)
        glass_x(b, G, d['x0'], d['x1'], Y1 + 1.06, Y1 + 2.3, d['z0'], 'GlassClear')
        glass_x(b, G, d['x0'], d['x1'], Y1 + 1.06, Y1 + 2.3, d['z1'], 'GlassClear')
        glass_z(b, G, d['z0'], d['z1'], Y1 + 1.45, Y1 + 2.3, d['x0'], 'GlassClear')
        glass_z(b, G, d['z0'], d['z1'], Y1 + 1.45, Y1 + 2.3, d['x1'], 'GlassClear')
        b.rbox(G, 'SignDark', d, Y1 + 2.3, Y1 + 2.62, pad=0.08)


def ticketing(b, L):
    t = L['TICKET_OFFICE']
    core = R(t['x0'], t['x1'], t['z0'] + 0.8, t['z1'] - 0.8)
    b.rbox(G, 'WallWhite', core, Y1, Y1 + 3.0, skip='y')
    b.rbox(G, 'SignBlue', R(t['x0'] - 0.1, t['x1'] + 0.1, t['z0'] + 0.5, t['z1'] - 0.5), Y1 + 2.55, Y1 + 3.2)
    b.rbox(G, 'WallWhite', R(t['x0'], t['x1'], t['z0'] + 0.1, t['z1'] - 0.1), Y1 + 3.2, Y1 + 3.3)
    for p in L['TICKET_POINTS']:
        f = p['foot']
        if p['kind'] == 'counter':
            b.rbox(G, 'CounterTop', f, Y1, Y1 + 1.05, skip='y')
            outer = f['z1'] if p['queueDir']['z'] > 0 else f['z0']
            glass_x(b, G, f['x0'], f['x1'], Y1 + 1.05, Y1 + 2.2, outer - p['queueDir']['z'] * 0.25, 'GlassClear')
            b.box(G, 'Stainless', f['x0'], f['x1'], Y1 + 2.2, Y1 + 2.26, min(outer, outer - p['queueDir']['z'] * 0.3),
                  max(outer, outer - p['queueDir']['z'] * 0.3))
            zi = core['z1'] if p['queueDir']['z'] > 0 else core['z0']
            b.box(G, 'Screen', p['x'] - 0.5, p['x'] + 0.5, Y1 + 1.9, Y1 + 2.5, min(zi, zi + p['queueDir']['z'] * 0.05),
                  max(zi, zi + p['queueDir']['z'] * 0.05))
            for x in (f['x0'], f['x1']):
                b.box(G, 'WallWhite', x - 0.05, x + 0.05, Y1, Y1 + 2.2, min(zi, outer), max(zi, outer))
        else:
            qx, qz = p['queueDir']['x'], p['queueDir']['z']
            b.rbox(G, 'MachineBlue', f, Y1, Y1 + 1.95, skip='y')
            if abs(qz) > abs(qx):
                zf = f['z1'] if qz > 0 else f['z0']
                b.box(G, 'Screen', f['x0'] + 0.12, f['x1'] - 0.12, Y1 + 1.05, Y1 + 1.6, min(zf, zf + qz * 0.02), max(zf, zf + qz * 0.02))
                b.box(G, 'MachineGrey', f['x0'] + 0.12, f['x1'] - 0.12, Y1 + 0.7, Y1 + 0.95, min(zf, zf + qz * 0.05), max(zf, zf + qz * 0.05))
            else:
                xf = f['x1'] if qx > 0 else f['x0']
                b.box(G, 'Screen', min(xf, xf + qx * 0.02), max(xf, xf + qx * 0.02), Y1 + 1.05, Y1 + 1.6, f['z0'] + 0.12, f['z1'] - 0.12)
                b.box(G, 'MachineGrey', min(xf, xf + qx * 0.05), max(xf, xf + qx * 0.05), Y1 + 0.7, Y1 + 0.95, f['z0'] + 0.12, f['z1'] - 0.12)
    # Blue enclosures behind the two rows of ticket machines.
    ms = [p for p in L['TICKET_POINTS'] if p['kind'] == 'machine']
    for hall in ('C', 'S'):
        row = [p for p in ms if p['hall'] == hall]
        if not row:
            continue
        x0 = min(p['foot']['x0'] for p in row)
        x1 = max(p['foot']['x1'] for p in row)
        z0 = min(p['foot']['z0'] for p in row)
        z1 = max(p['foot']['z1'] for p in row)
        if abs(row[0]['queueDir']['z']) > 0.5:
            qz = row[0]['queueDir']['z']
            zb = z0 if qz > 0 else z1
            b.box(G, 'MachineBlue', x0 - 0.8, x1 + 0.8, Y1, Y1 + 2.9, min(zb, zb - qz * 0.04), max(zb, zb - qz * 0.04))
            b.box(G, 'SignBlue', x0 - 0.8, x1 + 0.8, Y1 + 2.3, Y1 + 2.9, min(zb, zb + qz * 1.1), max(zb, zb + qz * 1.1))
            for x in (x0 - 0.8, x1 + 0.8):
                b.box(G, 'MachineBlue', x - 0.06, x + 0.06, Y1, Y1 + 2.3, min(zb, zb + qz * 1.1), max(zb, zb + qz * 1.1))
        else:
            qx = row[0]['queueDir']['x']
            xb = x0 if qx > 0 else x1
            b.box(G, 'MachineBlue', min(xb, xb - qx * 0.04), max(xb, xb - qx * 0.04), Y1, Y1 + 2.9, z0 - 0.8, z1 + 0.8)
            b.box(G, 'SignBlue', min(xb, xb + qx * 1.1), max(xb, xb + qx * 1.1), Y1 + 2.3, Y1 + 2.9, z0 - 0.8, z1 + 0.8)
            for z in (z0 - 0.8, z1 + 0.8):
                b.box(G, 'MachineBlue', min(xb, xb + qx * 1.1), max(xb, xb + qx * 1.1), Y1, Y1 + 2.3, z - 0.06, z + 0.06)


SHOP_COLORS = ['ShopGreen', 'ShopRed', 'ShopWarm', 'SignDark', 'ShopRed', 'ShopWarm']


def shops(b, L):
    for i, s in enumerate(L['SHOPS']):
        r = s['r']
        fr = s['front']
        cx, cz = (r['x0'] + r['x1']) / 2, (r['z0'] + r['z1']) / 2
        fx, fz = (fr['x0'] + fr['x1']) / 2, (fr['z0'] + fr['z1']) / 2
        col = SHOP_COLORS[i % len(SHOP_COLORS)]
        top = Y1 + 3.3
        b.rbox(G, 'WallWhite', r, top, top + 0.15)
        if abs(fz - cz) > abs(fx - cx):
            s_ = 1 if fz > cz else -1
            zf = r['z1'] if s_ > 0 else r['z0']
            zb = r['z0'] if s_ > 0 else r['z1']
            b.box(G, 'WallWhite', r['x0'], r['x1'], Y1, top, min(zb, zb + s_ * 0.12), max(zb, zb + s_ * 0.12))
            for x in (r['x0'], r['x1'] - 0.12):
                b.box(G, 'WallWhite', x, x + 0.12, Y1, top, r['z0'], r['z1'])
            b.box(G, col, r['x0'] - 0.05, r['x1'] + 0.05, Y1 + 2.6, top + 0.15, min(zf, zf + s_ * 0.12), max(zf, zf + s_ * 0.12))
            b.box(G, 'CounterTop', r['x0'] + 0.6, r['x1'] - 0.6, Y1, Y1 + 1.0, min(zf - s_ * 0.7, zf - s_ * 0.1), max(zf - s_ * 0.7, zf - s_ * 0.1))
            b.box(G, 'ShopGlow', r['x0'] + 0.3, r['x1'] - 0.3, Y1 + 1.2, Y1 + 2.5, min(zb + s_ * 0.13, zb + s_ * 0.17), max(zb + s_ * 0.13, zb + s_ * 0.17))
            for y in (Y1 + 0.5, Y1 + 1.1, Y1 + 1.7):
                b.box(G, 'ShopShelf', r['x0'] + 0.3, r['x1'] - 0.3, y, y + 0.05, min(zb + s_ * 0.17, zb + s_ * 0.6), max(zb + s_ * 0.17, zb + s_ * 0.6))
        else:
            s_ = 1 if fx > cx else -1
            xf = r['x1'] if s_ > 0 else r['x0']
            xb = r['x0'] if s_ > 0 else r['x1']
            b.box(G, 'WallWhite', min(xb, xb + s_ * 0.12), max(xb, xb + s_ * 0.12), Y1, top, r['z0'], r['z1'])
            for z in (r['z0'], r['z1'] - 0.12):
                b.box(G, 'WallWhite', r['x0'], r['x1'], Y1, top, z, z + 0.12)
            b.box(G, col, min(xf, xf + s_ * 0.12), max(xf, xf + s_ * 0.12), Y1 + 2.6, top + 0.15, r['z0'] - 0.05, r['z1'] + 0.05)
            b.box(G, 'CounterTop', min(xf - s_ * 0.7, xf - s_ * 0.1), max(xf - s_ * 0.7, xf - s_ * 0.1), Y1, Y1 + 1.0, r['z0'] + 0.6, r['z1'] - 0.6)
            b.box(G, 'ShopGlow', min(xb + s_ * 0.13, xb + s_ * 0.17), max(xb + s_ * 0.13, xb + s_ * 0.17), Y1 + 1.2, Y1 + 2.5, r['z0'] + 0.3, r['z1'] - 0.3)
            for y in (Y1 + 0.5, Y1 + 1.1, Y1 + 1.7):
                b.box(G, 'ShopShelf', min(xb + s_ * 0.17, xb + s_ * 0.6), max(xb + s_ * 0.17, xb + s_ * 0.6), y, y + 0.05, r['z0'] + 0.3, r['z1'] - 0.3)
    for a in L['AMENITIES']:
        r = a['r']
        top = Y1 + 3.3
        b.rbox(G, 'WallTile', r, Y1, top, skip='y')
        b.rbox(G, 'WallWhite', r, top, top + 0.15, pad=0.05)
        xf = r['x0'] if a['side'] < 0 else r['x1']
        s_ = a['side']
        zc = (r['z0'] + r['z1']) / 2
        for dz, m in ((-2.0, 'SignBlue'), (2.0, 'ShopRed')):
            b.box(G, 'Black', min(xf, xf + s_ * 0.03), max(xf, xf + s_ * 0.03), Y1, Y1 + 2.3, zc + dz - 0.7, zc + dz + 0.7)
            b.box(G, m, min(xf, xf + s_ * 0.05), max(xf, xf + s_ * 0.05), Y1 + 2.4, Y1 + 2.8, zc + dz - 0.7, zc + dz + 0.7)


def seating(b, L):
    for r in L['BENCHES']:
        zc = (r['z0'] + r['z1']) / 2
        b.box(G, 'SeatGrey', r['x0'] + 0.1, r['x1'] - 0.1, Y1 + 0.3, Y1 + 0.4, zc - 0.07, zc + 0.07)
        for x in (r['x0'] + 0.5, r['x1'] - 0.5):
            b.box(G, 'SeatGrey', x - 0.04, x + 0.04, Y1, Y1 + 0.32, zc - 0.5, zc + 0.5)
    for s in L['SEATS']:
        face = 1 if s['access']['z'] > s['z'] else -1
        x, z = s['x'], s['z']
        b.box(G, 'SeatBlue', x - 0.31, x + 0.31, Y1 + 0.4, Y1 + 0.46, z - 0.24, z + 0.26)
        zb = z - face * 0.26
        b.box(G, 'SeatBlue', x - 0.31, x + 0.31, Y1 + 0.46, Y1 + 0.88, zb - 0.035, zb + 0.035)


def vertical(b, L):
    level_y = L['LEVEL_Y']
    for k, geo in zip(L['BANKS'], L['BANK_GEOMETRY']):
        if k['lower'] == 1:
            bank(b, G, k, level_y)
        elif not k['outdoor']:
            opening_rails(b, G, geo['slabOpening'], k, Y1)
    for e in L['ELEVATORS']:
        elevator_shaft(b, e, L['ELEVATOR'])


def ceiling(b, L):
    """Floating beige ceiling rafts with dark gaps carrying louvres and linear lights."""
    box = L['CONCOURSE_BOX']
    holes = _openings(L, 'P') + [e['shaft'] for e in L['ELEVATORS']]
    for r in rect_subtract(box, holes):
        b.plane(G_CEIL, 'CeilingDark', r, CEIL - 0.01, up=False)
    y = CEIL - 0.42
    band = 4.9
    gap = 0.6
    z = box['z0'] + 0.25
    k = 0
    while z + band <= box['z1'] + 1e-6:
        raft = R(box['x0'] + 0.3, box['x1'] - 0.3, z, z + band)
        for r in rect_subtract(raft, [R(h['x0'] - 0.3, h['x1'] + 0.3, h['z0'] - 0.3, h['z1'] + 0.3) for h in holes]):
            b.rbox(G_CEIL, 'CeilingPanel', r, y, y + 0.08, skip='Y')
        zg = z + band + gap / 2
        if zg < box['z1'] - 0.5:
            if k % 2 == 0:
                for x in frange(box['x0'] + 3, box['x1'] - 9, 9.0):
                    b.box(G_CEIL, 'LightPanel', x, x + 6.5, y + 0.02, y + 0.06, zg - 0.11, zg + 0.11, skip='Y')
            else:
                b.box(G_CEIL, 'Louvre', box['x0'] + 0.3, box['x1'] - 0.3, y + 0.05, y + 0.12, zg - gap / 2, zg + gap / 2, skip='Y')
                for x in frange(box['x0'] + 7, box['x1'] - 9, 18.0):
                    b.box(G_CEIL, 'LightPanel', x, x + 4.0, y + 0.0, y + 0.04, zg - 0.09, zg + 0.09, skip='Y')
        z += band + gap
        k += 1
    # Hangers.
    for x in frange(box['x0'] + 10, box['x1'] - 10, 20):
        for zz in frange(box['z0'] + 3, box['z1'] - 3, 5.5):
            b.box(G_CEIL, 'SteelDark', x - 0.015, x + 0.015, y + 0.08, CEIL, zz - 0.015, zz + 0.015, skip='yY')


# --------------------------------------------------------------------------- #
# Exterior decks                                                               #
# --------------------------------------------------------------------------- #


def _door_clock(b, xc, wall, y_hang):
    """Round clock hung above a 2F door."""
    zc = wall * 25.9
    b.tube(G, 'SteelDark', (xc, Y1 + 3.3, zc - 0.08), (xc, Y1 + 3.3, zc + 0.08), 0.48, n=20, caps=True)
    b.tube(G, 'ClockFace', (xc, Y1 + 3.3, zc - 0.09), (xc, Y1 + 3.3, zc + 0.09), 0.42, n=20, caps=True)
    b.box(G, 'Black', xc - 0.02, xc + 0.02, Y1 + 3.3, Y1 + 3.62, zc - 0.10, zc + 0.10)
    b.box(G, 'Black', xc, xc + 0.24, Y1 + 3.28, Y1 + 3.32, zc - 0.10, zc + 0.10)
    b.box(G, 'SteelDark', xc - 0.04, xc + 0.04, Y1 + 3.78, y_hang, zc - 0.04, zc + 0.04)


def _door_canopy(b, xc, wall, depth):
    """Entrance canopy as built: white steel frame with louvre blades on raking struts from battered granite pylons."""
    zw = wall * 25.2
    zo = wall * (25.2 + depth)
    half = 9.0
    y_in, y_out = Y1 + 4.5, Y1 + 4.05
    ribs = (xc - half, xc - 5.5, xc, xc + 5.5, xc + half)
    for x in ribs:
        b.beam(G, 'SteelWhite', (x, y_in, zw), (x, y_out, zo), 0.16, 0.34)
    for t in (0.0, 1.0):
        z = zw + (zo - zw) * t
        y = y_in + (y_out - y_in) * t
        b.beam(G, 'SteelWhite', (xc - half, y, z), (xc + half, y, z), 0.14, 0.3)
    b.poly(G, 'GlassRoof', [(xc - half, y_in + 0.2, zw), (xc + half, y_in + 0.2, zw), (xc + half, y_out + 0.2, zo),
                            (xc - half, y_out + 0.2, zo)])
    # Louvre blades along the canopy.
    n = 10
    for i in range(1, n):
        t = i / n
        z = zw + (zo - zw) * t
        y = y_in + (y_out - y_in) * t + 0.3
        b.box(G, 'SteelWhite', xc - half - 0.3, xc + half + 0.3, y, y + 0.05, z - 0.2, z + 0.2)
    zp = wall * (25.2 + depth * 0.62)
    for x in (xc - 5.5, xc + 5.5):
        # Battered granite pylon.
        h = 3.3
        b.hexa(G, 'GraniteDark', [(x - 0.85, Y1, zp - 0.7), (x + 0.85, Y1, zp - 0.7), (x + 0.85, Y1, zp + 0.7), (x - 0.85, Y1, zp + 0.7),
                                  (x - 0.5, Y1 + h, zp - 0.45), (x + 0.5, Y1 + h, zp - 0.45), (x + 0.5, Y1 + h, zp + 0.45),
                                  (x - 0.5, Y1 + h, zp + 0.45)])
        top = (x, Y1 + h, zp)
        b.box(G, 'SteelWhite', x - 0.2, x + 0.2, Y1 + h, Y1 + h + 0.25, zp - 0.2, zp + 0.2)
        b.tube(G, 'SteelWhite', top, (x, y_in + (y_out - y_in) * 0.62 - 0.15, zp), 0.1, n=8)
        b.tube(G, 'SteelWhite', top, (x, y_out - 0.12, zo - wall * 0.3), 0.08, n=8)
        b.tube(G, 'SteelWhite', top, (x, y_in + (y_out - y_in) * 0.2 - 0.12, zw + (zo - zw) * 0.2), 0.08, n=8)
    _door_clock(b, xc, wall, y_in)


def _kerb_canopy(b, L):
    """Continuous canopy along the east drop-off kerb: dark posts on the kerb, white beams, glass and louvres."""
    ed, road = L['EAST_DECK'], L['EAST_DECK_ROAD']
    zw, zo = 25.25, road['z0'] + 0.7
    zpost = road['z0'] - 0.28
    y_in, y_out = Y1 + 4.4, Y1 + 3.95
    keep_clear = [(fb['x0'] - 0.8, fb['x1'] + 0.8) for fb in L['FOOTBRIDGES']]
    keep_clear += [(p['p']['x'] - 1.7, p['p']['x'] + 1.7) for p in L['PORTALS'] if p['tag'] == 'drop']
    x0, x1 = ed['x0'] + 0.5, ed['x1'] - 0.5
    b.poly(G, 'GlassRoof', [(x0, y_in + 0.2, zw), (x1, y_in + 0.2, zw), (x1, y_out + 0.2, zo), (x0, y_out + 0.2, zo)])
    for t in (0.0, 1.0):
        z = zw + (zo - zw) * t
        y = y_in + (y_out - y_in) * t
        b.beam(G, 'SteelWhite', (x0, y, z), (x1, y, z), 0.14, 0.28)
    n = 7
    for i in range(1, n):
        t = i / n
        z = zw + (zo - zw) * t
        y = y_in + (y_out - y_in) * t + 0.3
        b.box(G, 'SteelWhite', x0, x1, y, y + 0.05, z - 0.2, z + 0.2)
    yp = y_in + (y_out - y_in) * (zpost - zw) / (zo - zw)
    for x in spread(x0, x1, 6.5):
        b.beam(G, 'SteelWhite', (x, y_in, zw), (x, y_out, zo), 0.14, 0.3)
        if not any(a < x < c for a, c in keep_clear):
            b.box(G, 'SteelDark', x - 0.1, x + 0.1, Y1, yp - 0.15, zpost - 0.1, zpost + 0.1, skip='yY')
        else:
            # No post here: hang the rib from the facade instead.
            b.tube(G, 'SteelWhite', (x, CEIL - 0.2, 25.3), (x, y_out + 0.1, zo - 0.3), 0.04, n=6)
    for x in frange(x0 + 4.0, x1 - 4.0, 13.0):
        b.box(G, 'LightPanel', x - 1.0, x + 1.0, y_in - 0.5, y_in - 0.47, 27.0, 27.2, skip='Y')


def decks(b, L):
    wd, ed, road = L['WEST_DECK'], L['EAST_DECK'], L['EAST_DECK_ROAD']
    w4 = [k for k in L['BANKS'] if k['id'] == 'W4'][0]
    # West plaza deck bridging the road.
    b.rbox(G, 'SlabUnder', wd, SLAB1, Y1 - 0.004, skip='Y')
    b.plane(G, 'Paving', wd, Y1)
    for x in (-30.0, -10.0, 10.0, 30.0):
        b.box(G, 'Concrete', x - 0.5, x + 0.5, SLAB1 - 0.7, SLAB1, wd['z0'], wd['z1'])
    b.box(G, 'Precast', wd['x0'], wd['x1'], SLAB1 - 0.15, Y1 + 0.12, wd['z0'] - 0.15, wd['z0'])
    for x in (wd['x0'], wd['x1']):
        s = -1 if x < 0 else 1
        b.box(G, 'Precast', min(x, x + s * 0.15), max(x, x + s * 0.15), SLAB1 - 0.15, Y1 + 0.12, wd['z0'], wd['z1'])
        balustrade(b, G, (x, Y1 + 0.12, wd['z0']), (x, Y1 + 0.12, wd['z1']), 1.1, 'GlassGreen')
    hw = w4['width'] / 2 + 0.5
    for a, c in cut_spans(wd['x0'], wd['x1'], [(-hw, hw)]):
        balustrade(b, G, (a, Y1 + 0.12, wd['z0']), (c, Y1 + 0.12, wd['z0']), 1.1, 'GlassGreen')
    # Planters and disc lamps on the deck (clear of the walking lines).
    for i, x in enumerate((-27.0, 27.0)):
        planter(b, G, R(x - 2.2, x + 2.2, -47.4, -42.6), Y1, 0.5, seed=40 + i)
        planter(b, G, R(x - 1.8, x + 1.8, -37.0, -33.4), Y1, 0.5, seed=50 + i, with_tree=False)
        disc_lamp(b, G, x - (4.0 if x > 0 else -4.0), -40.0, Y1, 5.6)
    # East kerb-side deck and the elevated drop-off road.
    b.rbox(G, 'SlabUnder', R(ed['x0'], ed['x1'], ed['z0'], road['z1']), SLAB1, Y1 - 0.14, skip='Y')
    b.rbox(G, 'SlabUnder', R(road['x0'], ed['x0'], road['z0'], road['z1']), SLAB1, Y1 - 0.14, skip='Y')
    b.rbox(G, 'SlabUnder', R(ed['x1'], road['x1'], road['z0'], road['z1']), SLAB1, Y1 - 0.14, skip='Y')
    b.rbox(G, 'Paving', ed, Y1 - 0.14, Y1, skip='y')
    bridges = [(fb['x0'], fb['x1']) for fb in L['FOOTBRIDGES']]
    b.plane(G, 'Asphalt', road, Y1 - 0.13)
    # Yellow kerb line, lane line, crossings to the footbridges.
    for a, c in cut_spans(ed['x0'], ed['x1'], bridges):
        b.box(G, 'MarkYellow', a, c, Y1 - 0.13, Y1 - 0.12, road['z0'] + 0.15, road['z0'] + 0.3, skip='y')
        b.box(G, 'Tactile', a, c, Y1, Y1 + 0.008, ed['z1'] - 0.7, ed['z1'] - 0.3, skip='y')
    zc = (road['z0'] + road['z1']) / 2
    x = road['x0'] + 2
    while x < road['x1'] - 4:
        if not any(a - 1 < x < c + 1 or a - 1 < x + 3 < c + 1 for a, c in bridges):
            b.box(G, 'MarkWhite', x, x + 3.0, Y1 - 0.13, Y1 - 0.12, zc - 0.06, zc + 0.06, skip='y')
        x += 8.0
    for fb in L['FOOTBRIDGES']:
        xs = fb['x0'] + 0.25
        while xs + 0.45 <= fb['x1']:
            b.box(G, 'MarkWhite', xs, xs + 0.45, Y1 - 0.13, Y1 - 0.118, road['z0'] + 0.3, road['z1'] - 0.3, skip='y')
            xs += 0.9
    # Outer parapet of the road with a steel rail.
    for a, c in cut_spans(road['x0'], road['x1'], bridges):
        b.box(G, 'Precast', a, c, SLAB1 - 0.1, Y1 + 0.85, road['z1'], road['z1'] + 0.25)
        b.box(G, 'SteelGrey', a, c, Y1 + 1.0, Y1 + 1.06, road['z1'] + 0.09, road['z1'] + 0.16)
        for xx in spread(a + 0.2, c - 0.2, 2.5):
            b.box(G, 'SteelGrey', xx - 0.03, xx + 0.03, Y1 + 0.85, Y1 + 1.0, road['z1'] + 0.09, road['z1'] + 0.16)
    # Inner edge of the road beyond the walkway, deck ends.
    for (a, c) in ((road['x0'], ed['x0']), (ed['x1'], road['x1'])):
        b.box(G, 'Precast', a, c, SLAB1 - 0.1, Y1 + 0.85, road['z0'] - 0.25, road['z0'])
    for x in (ed['x0'], ed['x1']):
        balustrade(b, G, (x, Y1, ed['z0'] + 0.3), (x, Y1, ed['z1']), 1.1, 'GlassGreen')
    # Cross beams on the deck columns.
    for x in frange(road['x0'], road['x1'], 15):
        b.box(G, 'Concrete', x - 0.5, x + 0.5, SLAB1 - 0.7, SLAB1, 29.6, road['z1'])
    # Ramps down to the ground at both ends of the road, on single piers along the kerb line.
    pier_z = L['EAST_SIDEWALK']['z1'] + 0.6
    cross_x = [(c['x0'] + c['x1']) / 2 for c in L['CROSSWALKS'] if c['z0'] > 0]
    yt = Y1 - 0.13
    z0, z1 = road['z0'], road['z1']
    for sx, x0 in ((1, road['x1']), (-1, road['x0'])):
        x1 = x0 + sx * EAST_RAMP_LEN
        b.hexa(G, 'Asphalt', [(x0, yt - 0.55, z0), (x1, -0.55, z0), (x1, -0.55, z1), (x0, yt - 0.55, z1),
                              (x0, yt, z0), (x1, 0.0, z0), (x1, 0.0, z1), (x0, yt, z1)])
        b.hexa(G, 'SlabUnder', [(x0, yt - 0.62, z0), (x1, -0.62, z0), (x1, -0.62, z1), (x0, yt - 0.62, z1),
                                (x0, yt - 0.55, z0), (x1, -0.55, z0), (x1, -0.55, z1), (x0, yt - 0.55, z1)])
        # Parapets tapering out over the last metres, lane line down the middle.
        xe = x1 - sx * 8.0
        ye = yt * 8.0 / EAST_RAMP_LEN
        for z in (z0 - 0.25, z1):
            b.hexa(G, 'Precast', [(x0, yt - 0.6, z), (xe, ye - 0.6, z), (xe, ye - 0.6, z + 0.25), (x0, yt - 0.6, z + 0.25),
                                  (x0, yt + 0.98, z), (xe, ye + 0.98, z), (xe, ye + 0.98, z + 0.25), (x0, yt + 0.98, z + 0.25)])
            b.hexa(G, 'Precast', [(xe, ye - 0.6, z), (x1, -0.3, z), (x1, -0.3, z + 0.25), (xe, ye - 0.6, z + 0.25),
                                  (xe, ye + 0.98, z), (x1, 0.12, z), (x1, 0.12, z + 0.25), (xe, ye + 0.98, z + 0.25)])
        zc = (z0 + z1) / 2
        d = 3.0
        while d < EAST_RAMP_LEN - 6:
            xa, xb = x0 + sx * d, x0 + sx * (d + 3.0)
            ya, yb = yt * (1 - d / EAST_RAMP_LEN), yt * (1 - (d + 3.0) / EAST_RAMP_LEN)
            b.poly(G, 'MarkWhite', [(xa, ya + 0.012, zc - 0.06), (xb, yb + 0.012, zc - 0.06), (xb, yb + 0.012, zc + 0.06),
                                    (xa, ya + 0.012, zc + 0.06)], (0, 1, 0))
            d += 8.0
        for dist in (14.0, 28.0, 42.0, 56.0):
            xx = x0 + sx * dist
            yy = yt * (1 - dist / EAST_RAMP_LEN)
            if yy > 2.4 and not any(abs(k - xx) < 3.5 for k in cross_x):
                b.vcyl(G_GROUND, 'Concrete', xx, pier_z, 0.4, 0.0, yy - 1.2, n=14, caps=False)
                b.box(G_GROUND, 'Concrete', xx - 0.55, xx + 0.55, yy - 1.25, yy - 0.5, z0 + 0.3, z1 - 0.3)
    # Lamp posts on the outer parapet of the elevated road.
    for x in frange(road['x0'] + 12.0, road['x1'] - 8.0, 22.0):
        if any(a - 3 < x < c + 3 for a, c in bridges):
            continue
        street_light(b, G, x, road['z1'] + 0.12, -1, h=5.2, arm=2.0, y=Y1 + 0.85)
    # Entrance canopies on the west side, the continuous kerb canopy on the east side.
    for d in L['DOORWAYS']:
        if d['id'] == '3':
            continue
        if d['wall'] > 0:
            _door_clock(b, d['x'], 1, Y1 + 4.4)
        else:
            _door_canopy(b, d['x'], -1, 5.6)
    _kerb_canopy(b, L)


def footbridges(b, L):
    road = L['EAST_DECK_ROAD']
    for fb in L['FOOTBRIDGES']:
        xc = (fb['x0'] + fb['x1']) / 2
        z0, z1 = road['z1'], fb['z1']
        b.box(G, 'SteelWhite', fb['x0'] - 0.2, fb['x1'] + 0.2, Y1 - 0.75, Y1 - 0.02, z0, z1, skip='Y')
        b.plane(G, 'Paving', R(fb['x0'], fb['x1'], z0, z1), Y1)
        for x in (fb['x0'], fb['x1']):
            balustrade(b, G, (x, Y1, z0), (x, Y1, z1), 1.2, 'GlassGreen')
        # Cable-stayed: a pair of raking white pylons beside the deck with stays to its edges.
        zp = 48.6
        for s in (-1, 1):
            base = (xc + s * 3.3, 0.0, zp)
            top = (xc + s * 5.6, 21.0, zp - 1.5)
            b.tube(G, 'SteelWhite', base, top, 0.42, 0.2, n=10, caps=True)
            b.box(G_GROUND, 'Concrete', base[0] - 0.9, base[0] + 0.9, 0.0, 0.6, zp - 0.9, zp + 0.9)
            edge = xc + s * 2.2
            for zz in (38.5, 41.5, 44.5, 51.5, 54.5):
                b.tube(G, 'SteelWhite', top, (edge, Y1 - 0.2, zz), 0.03, n=5)
            b.beam(G, 'SteelWhite', (xc + s * 2.0, Y1 - 0.4, zp), (xc + s * 3.75, Y1 - 0.4, zp), 0.5, 0.5)
        b.tube(G, 'SteelWhite', (xc - 4.75, 13.5, zp - 0.96), (xc + 4.75, 13.5, zp - 0.96), 0.12, n=8)


def transfer_walkway(b, L):
    """Enclosed 2F walkway from exit 3 to the TRA station, with moving walks."""
    legs = L['RAIL_CORRIDOR']
    a, c = legs
    top = Y1 + 3.3
    for r in legs:
        b.rbox(G, 'SteelWhite', r, SLAB1, Y1 - 0.004, skip='Y')
        b.plane(G, 'GraniteFloor', r, Y1)
        b.rbox(G, 'RoofEdge', r, top, top + 0.3, pad=0.4)
        b.plane(G, 'CeilingPanel', r, top - 0.01, up=False)
    # Leg A runs along z from the station facade.
    glazing_z(b, G, c['z1'], -25.3, Y1, top, a['x0'], 3.0, (Y1 + 1.1,), 'GlassClear')
    glazing_z(b, G, a['z0'], -25.3, Y1, top, a['x1'], 3.0, (Y1 + 1.1,), 'GlassClear')
    glazing_x(b, G, a['x0'], a['x1'], Y1, top, a['z0'], 3.0, (Y1 + 1.1,), 'GlassClear')
    # Leg B runs along x to the TRA station.
    glazing_x(b, G, c['x0'], c['x1'], Y1, top, c['z0'], 3.0, (Y1 + 1.1,), 'GlassClear')
    glazing_x(b, G, c['x0'], a['x0'], Y1, top, c['z1'], 3.0, (Y1 + 1.1,), 'GlassClear')
    for x in frange(c['x0'] + 6, c['x1'] - 6, 8):
        zc = (c['z0'] + c['z1']) / 2
        b.box(G, 'LightPanel', x - 2.0, x + 2.0, top - 0.04, top - 0.012, zc - 0.12, zc + 0.12, skip='Y')
    for z in frange(a['z0'] + 6, a['z1'] - 4, 8):
        xc = (a['x0'] + a['x1']) / 2
        b.box(G, 'LightPanel', xc - 0.12, xc + 0.12, top - 0.04, top - 0.012, z - 2.0, z + 2.0, skip='Y')
    # Moving walks: balustrades and end plates (the belts are animated by the app).
    for m in L['MOVING_WALKS']:
        b.rbox(G, 'Black', m, Y1 + 0.0, Y1 + 0.018, skip='y')
        for z in (m['z0'], m['z1']):
            b.box(G, 'Stainless', m['x0'], m['x1'], Y1, Y1 + 0.22, z - 0.06, z + 0.06)
            glass_x(b, G, m['x0'] + 0.3, m['x1'] - 0.3, Y1 + 0.22, Y1 + 0.95, z, 'GlassClear')
            b.box(G, 'Rubber', m['x0'], m['x1'], Y1 + 0.95, Y1 + 1.02, z - 0.045, z + 0.045)
        for x in (m['x0'] - 0.5, m['x1'] - 0.3):
            b.box(G, 'Stainless', x, x + 0.8, Y1, Y1 + 0.022, m['z0'], m['z1'], skip='y')
    # Supports: single piers with cantilever heads, placed clear of roads and walking areas.
    for z in (-30.0, -56.0, -66.0):
        x = a['x0'] - 0.5
        b.box(G_GROUND, 'Concrete', x - 0.5, x + 0.5, 0.0, SLAB1, z - 0.5, z + 0.5, skip='yY')
        b.box(G_GROUND, 'Concrete', x - 0.5, a['x1'], SLAB1 - 0.6, SLAB1, z - 0.5, z + 0.5)
    for x in frange(c['x0'] + 3, c['x1'] - 4, 16):
        zc = (c['z0'] + c['z1']) / 2
        b.box(G_GROUND, 'Concrete', x - 0.6, x + 0.6, 0.0, SLAB1 - 0.6, zc - 0.6, zc + 0.6, skip='yY')
        b.box(G_GROUND, 'Concrete', x - 0.7, x + 0.7, SLAB1 - 0.6, SLAB1, c['z0'], c['z1'])


def build(b, L):
    slab(b, L)
    facade(b, L)
    columns(b, L)
    gates(b, L)
    ticketing(b, L)
    shops(b, L)
    seating(b, L)
    vertical(b, L)
    ceiling(b, L)
    decks(b, L)
    footbridges(b, L)
    transfer_walkway(b, L)


_ = (math, glass_z)
