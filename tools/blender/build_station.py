"""
Builds the THSR Taichung station model and exports it as GLB.

    blender -b --factory-startup --python tools/blender/build_station.py -- [options]

Options (after the "--"):
    --out <path>       GLB path (default public/models/station/station.glb)
    --preview <dir>    also render preview stills into <dir>
    --only a,b,c       build only these parts (site, ground, concourse, platform, envelope, roof)
    --shots a,b        render only these preview shots (by their letter prefix)
    --probe            build a tiny API test scene instead of the station
    --draco            enable Draco mesh compression

The layout comes from tools/blender/layout.json, which is generated from
src/world/layout.ts by tools/blender/export-layout.mts, so the model matches
the simulation exactly.
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import sb_core  # noqa: E402
import sb_tex  # noqa: E402
from sb_core import Builder  # noqa: E402


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opts = {'out': os.path.join(HERE, '..', '..', 'public', 'models', 'station', 'station.glb'), 'preview': None,
            'only': None, 'probe': False, 'draco': False, 'shots': None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--out':
            opts['out'] = argv[i + 1]
            i += 1
        elif a == '--preview':
            opts['preview'] = argv[i + 1]
            i += 1
        elif a == '--only':
            opts['only'] = set(argv[i + 1].split(','))
            i += 1
        elif a == '--shots':
            opts['shots'] = set(argv[i + 1].split(','))
            i += 1
        elif a == '--probe':
            opts['probe'] = True
        elif a == '--draco':
            opts['draco'] = True
        i += 1
    opts['out'] = os.path.abspath(opts['out'])
    return opts


def probe(b):
    b.box('L0_site', 'Paving', -10, 10, -0.2, 0, -10, 10)
    b.box('L0_site', 'Concrete', -1, 1, 0, 3, -1, 1)
    b.tube('L3_roofFrame', 'SteelWhite', (-4, 0, 3), (4, 5, -3), 0.1, 0.1, mid=0.3, caps=True)
    b.ball('L3_roofFrame', 'SteelWhite', (4, 5, -3), 0.4)
    b.box('L1_concourse', 'GlassGreen', 3, 3.05, 0, 3, -4, 4)
    b.box('L1_concourse', 'LightPanel', -5, -4, 2, 2.1, -1, 1)
    b.extrude('L0_site', 'Precast', [(0, 0), (1, 0), (1, 0.4), (0.4, 0.4), (0.4, 2), (0, 2)], 'x', -8, -3)
    b.beam('L0_site', 'SteelBlue', (-6, 4, 5), (6, 5, 5), 0.4, 0.6)
    b.plane('L0_site', 'GraniteFloor', sb_core.R(-10, 10, 10, 20), 0.0)
    b.box('L0_site', 'City0', 12, 20, 0, 10, -5, 5)


SHOTS_PROBE = {'probe': ((14, 9, 22), (0, 1.5, 0), 35)}


def main():
    opts = parse_args()
    t0 = time.time()
    sb_core.reset_scene()
    sb_tex.build_textures()
    sb_tex.build_materials()
    print('textures + materials: %.1fs' % (time.time() - t0))
    b = Builder()
    shots = SHOTS_PROBE
    if opts['probe']:
        probe(b)
    else:
        import sb_station
        with open(os.path.join(HERE, 'layout.json'), encoding='utf-8') as fh:
            layout = json.load(fh)
        shots = sb_station.build(b, layout, opts['only'])
    v, f = b.stats()
    print('geometry: %d vertices, %d faces (%.1fs)' % (v, f, time.time() - t0))
    b.realize()
    os.makedirs(os.path.dirname(opts['out']), exist_ok=True)
    sb_core.export_glb(opts['out'], opts['draco'])
    print('exported %s (%.2f MB, %.1fs)' % (opts['out'], os.path.getsize(opts['out']) / 1e6, time.time() - t0))
    if opts['preview']:
        os.makedirs(opts['preview'], exist_ok=True)
        if opts['shots']:
            shots = {k: v for k, v in shots.items() if k.split('_')[0] in opts['shots'] or k in opts['shots']}
        sb_core.render_previews(opts['preview'], shots)
        print('previews done (%.1fs)' % (time.time() - t0))


if __name__ == '__main__':
    main()
