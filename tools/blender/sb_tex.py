"""
Procedural textures (numpy) and the material palette of the station model.

Every texture tiles seamlessly. Arrays are (H, W, 3) floats in sRGB display
space (row 0 = bottom), or tangent-space normal maps.
"""
import numpy as np

from sb_core import defmat, make_image

# --------------------------------------------------------------------------- #
# Noise helpers                                                                #
# --------------------------------------------------------------------------- #


def value_noise(size, cells, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((cells, cells))
    t = np.arange(size) * cells / size
    i0 = np.floor(t).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = t - np.floor(t)
    f = f * f * (3 - 2 * f)
    fx = f[None, :]
    fy = f[:, None]
    a = g[np.ix_(i0, i0)]
    b = g[np.ix_(i0, i1)]
    c = g[np.ix_(i1, i0)]
    d = g[np.ix_(i1, i1)]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(size, base=4, octaves=5, seed=0, gain=0.5):
    out = np.zeros((size, size))
    amp = 1.0
    tot = 0.0
    cells = base
    for o in range(octaves):
        if cells > size:
            break
        out += amp * value_noise(size, cells, seed * 131 + o)
        tot += amp
        amp *= gain
        cells *= 2
    return out / tot


def blur(a, passes=1):
    for _ in range(passes):
        a = (np.roll(a, 1, 0) + a + np.roll(a, -1, 0)) / 3.0
        a = (np.roll(a, 1, 1) + a + np.roll(a, -1, 1)) / 3.0
    return a


def white(size, seed):
    return np.random.default_rng(seed).random((size, size))


def speckle(size, seed, density=0.08, soft=1):
    w = white(size, seed)
    return blur((w < density).astype(float), soft)


def grid(size, nx, ny, joint, seed, tint=0.04):
    """Tile grid: returns (joint mask 0..1, per-tile tint field around 0)."""
    rng = np.random.default_rng(seed)
    xs = np.arange(size)
    px = size / nx
    py = size / ny
    jx = ((xs % px) < joint) | ((xs % px) >= px - 0)
    jy = ((xs % py) < joint)
    mask = np.zeros((size, size))
    mask[:, jx] = 1.0
    mask[jy, :] = 1.0
    tints = rng.uniform(-tint, tint, (ny, nx))
    ti = np.minimum((xs / px).astype(int), nx - 1)
    tj = np.minimum((xs / py).astype(int), ny - 1)
    field = tints[np.ix_(tj, ti)]
    return mask, field


def colorize(base, shade):
    """base rgb (3,), shade (H, W) multiplier -> (H, W, 3)."""
    return np.clip(np.asarray(base)[None, None, :] * shade[..., None], 0, 1)


def normal_map(height, strength=2.0):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, nz / l * 0.5 + 0.5], axis=-1)


# --------------------------------------------------------------------------- #
# Textures                                                                     #
# --------------------------------------------------------------------------- #


def build_textures():
    S = 1024
    H = 512

    # Polished beige granite floor, 0.6 m slabs (texture = 2.4 m).
    m, t = grid(S, 4, 4, 2, 11, 0.035)
    sh = 1.0 + (fbm(S, 6, 5, 1) - 0.5) * 0.16 + t
    sh -= speckle(S, 2, 0.10, 1) * 0.16
    sh += speckle(S, 3, 0.05, 1) * 0.10
    sh *= 1.0 - m * 0.30
    make_image('granite_floor', colorize((0.80, 0.75, 0.66), sh))
    make_image('granite_floor_n', normal_map(blur(1.0 - m, 1), 1.4), True)

    # Grey platform tiles, 0.3 m (texture = 2.4 m).
    m, t = grid(S, 8, 8, 3, 21, 0.05)
    sh = 1.0 + (fbm(S, 8, 5, 4) - 0.5) * 0.14 + t - speckle(S, 5, 0.08, 1) * 0.08
    sh *= 1.0 - m * 0.38
    make_image('platform_tile', colorize((0.73, 0.73, 0.71), sh))
    make_image('platform_tile_n', normal_map(blur(1.0 - m, 1), 2.2), True)

    # Outdoor pavers, 0.4 m (texture = 3.2 m).
    m, t = grid(S, 8, 8, 3, 31, 0.07)
    sh = 1.0 + (fbm(S, 5, 5, 7) - 0.5) * 0.20 + t - speckle(S, 8, 0.10, 1) * 0.06
    sh *= 1.0 - m * 0.30
    make_image('paving', colorize((0.85, 0.84, 0.80), sh))
    make_image('paving_n', normal_map(blur(1.0 - m, 1), 2.0), True)

    # Darker plaza band paving (texture = 3.2 m).
    m, t = grid(S, 8, 16, 3, 33, 0.06)
    sh = 1.0 + (fbm(S, 5, 5, 9) - 0.5) * 0.18 + t
    sh *= 1.0 - m * 0.28
    make_image('paving_dark', colorize((0.50, 0.47, 0.45), sh))

    # Smooth precast concrete with vertical panel joints every 2.5 m (texture = 5 m).
    xs = np.arange(S)
    joint = np.zeros((S, S))
    for k in range(2):
        c = int(S * k / 2)
        joint[:, (xs - c) % S < 4] = 1.0
    streak = blur(np.repeat(white(S, 12)[:1, :], S, 0), 3)
    sh = 1.0 + (fbm(S, 4, 5, 10) - 0.5) * 0.10 + (streak - 0.5) * 0.05
    sh *= 1.0 - joint * 0.32
    make_image('precast', colorize((0.86, 0.83, 0.77), sh))
    make_image('precast_n', normal_map(blur(1.0 - joint, 1), 2.0), True)

    # Cast concrete (texture = 4 m).
    sh = 1.0 + (fbm(S, 4, 6, 14) - 0.5) * 0.26 - speckle(S, 15, 0.03, 1) * 0.12
    ys = np.arange(S)
    form = ((ys % (S // 4)) < 2).astype(float)[:, None] * np.ones((1, S))
    sh *= 1.0 - form * 0.10
    make_image('concrete', colorize((0.64, 0.64, 0.62), sh))

    # Asphalt (texture = 4 m).
    sh = 1.0 + (white(H, 16) - 0.5) * 0.45 + (fbm(H, 4, 4, 17) - 0.5) * 0.30
    make_image('asphalt', colorize((0.17, 0.17, 0.18), blur(sh, 1) * 0.5 + sh * 0.5))

    # Standing-seam / corrugated metal sheet (texture = 2 m, seams along v).
    xs = np.arange(H)
    prof = 0.5 + 0.5 * np.cos(2 * np.pi * xs * 8 / H)
    height = np.repeat(prof[None, :], H, 0)
    sh = 0.92 + height * 0.10 + (fbm(H, 4, 4, 18) - 0.5) * 0.05
    make_image('metal_sheet', colorize((0.84, 0.86, 0.87), sh))
    make_image('metal_roof', colorize((0.72, 0.74, 0.76), sh))
    make_image('metal_soffit', colorize((0.25, 0.26, 0.28), sh))
    make_image('metal_sheet_n', normal_map(height * 6.0, 1.6), True)

    # Beige ceiling panels 1.2 x 0.6 m (texture = 2.4 m).
    m, t = grid(H, 2, 4, 2, 41, 0.02)
    sh = 1.0 + (fbm(H, 8, 4, 19) - 0.5) * 0.04 + t
    sh *= 1.0 - m * 0.35
    make_image('ceiling_panel', colorize((0.86, 0.82, 0.73), sh))

    # Dark grey granite cladding 0.9 x 0.6 m (texture = 1.8 m).
    m, t = grid(H, 2, 3, 2, 43, 0.04)
    sh = 1.0 + (fbm(H, 8, 5, 20) - 0.5) * 0.25 + t + speckle(H, 22, 0.10, 1) * 0.25
    sh *= 1.0 - m * 0.45
    make_image('granite_dark', colorize((0.33, 0.33, 0.34), sh))

    # Light ceramic wall tiles 0.2 m (texture = 1.2 m).
    m, t = grid(H, 6, 6, 2, 45, 0.03)
    sh = 1.0 + t + (fbm(H, 6, 3, 23) - 0.5) * 0.04
    sh *= 1.0 - m * 0.25
    make_image('wall_tile', colorize((0.86, 0.87, 0.86), sh))
    make_image('wall_tile_n', normal_map(blur(1.0 - m, 1), 1.5), True)

    # Grass (texture = 6 m).
    n1 = fbm(H, 6, 6, 24)
    n2 = white(H, 25)
    g = np.stack([0.26 + n1 * 0.14, 0.42 + n1 * 0.18 + (n2 - 0.5) * 0.08, 0.17 + n1 * 0.08], axis=-1)
    make_image('grass', np.clip(g, 0, 1))

    # Tree foliage (texture = 3 m).
    n1 = fbm(256, 8, 5, 26)
    n2 = white(256, 27)
    g = np.stack([0.16 + n1 * 0.16, 0.34 + n1 * 0.26 + (n2 - 0.5) * 0.10, 0.12 + n1 * 0.08], axis=-1)
    make_image('foliage', np.clip(g, 0, 1))

    # Tactile paving: yellow with studs (texture = 0.4 m).
    T = 128
    yy, xx = np.mgrid[0:T, 0:T]
    cx = (xx % (T // 4)) - T // 8
    cy = (yy % (T // 4)) - T // 8
    dot = np.clip(1.0 - (np.sqrt(cx * cx + cy * cy) / (T / 11.0)), 0, 1)
    sh = 0.86 + dot * 0.22
    make_image('tactile', colorize((0.96, 0.78, 0.10), sh))
    make_image('tactile_n', normal_map(blur(dot, 1) * 4.0, 2.0), True)

    # Louvre slats (texture = 1 m, slats along u).
    ys = np.arange(256)
    slat = ((ys % 32) / 32.0)
    sh = 0.55 + 0.6 * np.repeat(slat[:, None], 256, 1)
    make_image('louvre', colorize((0.42, 0.43, 0.44), sh))

    # Generic city facades with window grids (texture = 12 m wide x 9.6 m tall: 3 floors).
    rng = np.random.default_rng(77)
    for k, base in enumerate([(0.74, 0.72, 0.68), (0.62, 0.66, 0.70), (0.78, 0.74, 0.66), (0.58, 0.58, 0.60)]):
        col = np.ones((H, H, 3)) * np.asarray(base)[None, None, :]
        col *= (1.0 + (fbm(H, 4, 4, 50 + k) - 0.5) * 0.10)[..., None]
        emit = np.zeros((H, H, 3))
        nxw, nyw = 6, 3
        cw, ch = H // nxw, H // nyw
        for j in range(nyw):
            for i in range(nxw):
                x0 = i * cw + int(cw * 0.18)
                x1 = (i + 1) * cw - int(cw * 0.18)
                y0 = j * ch + int(ch * 0.30)
                y1 = (j + 1) * ch - int(ch * 0.16)
                glass = np.array([0.30, 0.37, 0.43]) * rng.uniform(0.88, 1.12)
                col[y0:y1, x0:x1, :] = glass
                if rng.random() < 0.38:
                    warm = np.array([1.0, 0.86, 0.60]) * rng.uniform(0.5, 1.0)
                    emit[y0:y1, x0:x1, :] = warm
            col[j * ch:j * ch + 3, :, :] *= 0.8
        make_image('city%d' % k, np.clip(col, 0, 1))
        make_image('city%d_e' % k, emit)


# --------------------------------------------------------------------------- #
# Materials                                                                    #
# --------------------------------------------------------------------------- #


def build_materials():
    # Stone, concrete and paving.
    defmat('GraniteFloor', tex='granite_floor', normal='granite_floor_n', rough=0.32, tile=2.4, normal_strength=0.5)
    defmat('PlatformTile', tex='platform_tile', normal='platform_tile_n', rough=0.62, tile=2.4, normal_strength=0.7)
    defmat('Paving', tex='paving', normal='paving_n', rough=0.82, tile=3.2, normal_strength=0.7)
    defmat('PavingDark', tex='paving_dark', rough=0.8, tile=3.2)
    defmat('Precast', tex='precast', normal='precast_n', rough=0.72, tile=5.0, normal_strength=0.6)
    defmat('Concrete', tex='concrete', rough=0.86, tile=4.0)
    defmat('ConcreteDark', color='#5b5d60', rough=0.88)
    defmat('SlabUnder', color='#8a8c8d', rough=0.9)
    defmat('Asphalt', tex='asphalt', rough=0.93, tile=4.0)
    defmat('GraniteDark', tex='granite_dark', rough=0.42, tile=1.8)
    defmat('WallTile', tex='wall_tile', normal='wall_tile_n', rough=0.45, tile=1.2, normal_strength=0.5)
    defmat('WallBeige', color='#d8d0bd', rough=0.75)
    defmat('WallWhite', color='#eceae4', rough=0.7)
    defmat('Tactile', tex='tactile', normal='tactile_n', rough=0.6, tile=0.4)
    defmat('Kerb', color='#b9b8b3', rough=0.85)
    defmat('Grass', tex='grass', rough=1.0, tile=6.0)
    defmat('Soil', color='#5a4a38', rough=1.0)
    defmat('Foliage', tex='foliage', rough=0.95, tile=3.0)
    defmat('FoliageDark', color='#2f5a2c', rough=0.95)
    defmat('Bark', color='#5d4a3a', rough=0.95)
    # Paint / markings (thin slabs laid on top of surfaces).
    defmat('MarkWhite', color='#e9e9e4', rough=0.7)
    defmat('MarkYellow', color='#f2c318', rough=0.7)
    defmat('MarkOrange', color='#ec6a17', rough=0.7)
    defmat('MarkRed', color='#c8281e', rough=0.7)
    defmat('MarkBlue', color='#2456a6', rough=0.7)
    # Metals.
    defmat('SteelWhite', color='#eef0f1', rough=0.42, metal=0.15)
    defmat('SteelGrey', color='#8d9296', rough=0.45, metal=0.55)
    defmat('SteelDark', color='#3a3f45', rough=0.5, metal=0.5)
    defmat('SteelBlue', color='#44617f', rough=0.45, metal=0.35)
    defmat('Stainless', color='#c9ccce', rough=0.28, metal=0.9)
    defmat('Rail', color='#6c6359', rough=0.4, metal=0.8)
    defmat('RoofSkin', tex='metal_roof', normal='metal_sheet_n', rough=0.38, metal=0.6, tile=2.0)
    defmat('RoofSoffit', tex='metal_soffit', normal='metal_sheet_n', rough=0.6, metal=0.3, tile=2.0)
    defmat('RoofEdge', color='#e6e8ea', rough=0.4, metal=0.3)
    defmat('RoofFascia', color='#565b60', rough=0.45, metal=0.5)
    defmat('CeilingPanel', tex='ceiling_panel', rough=0.8, tile=2.4)
    defmat('CeilingDark', color='#3d3b38', rough=0.9)
    defmat('Louvre', tex='louvre', rough=0.6, metal=0.3, tile=1.0)
    defmat('PanelDarkGrey', color='#4a4d51', rough=0.5, metal=0.4)
    defmat('Rubber', color='#141414', rough=0.7)
    defmat('StairTread', color='#9a9a97', rough=0.7)
    defmat('StairNosing', color='#f0c21c', rough=0.6)
    # Glass.
    defmat('GlassGreen', color='#4f9480', rough=0.08, metal=0.0, alpha=0.46, double=True)
    defmat('GlassClear', color='#cfe3ea', rough=0.06, alpha=0.22, double=True)
    defmat('GlassRoof', color='#b7d3dc', rough=0.1, alpha=0.30, double=True)
    defmat('GlassDark', color='#27343c', rough=0.1, metal=0.4)
    # Furniture, equipment, signage.
    defmat('SeatBlue', color='#2f4f7a', rough=0.55)
    defmat('SeatMetal', color='#a3a8ad', rough=0.4, metal=0.7)
    defmat('SignSlate', color='#3d5874', rough=0.5)
    defmat('SeatGrey', color='#70757b', rough=0.5, metal=0.3)
    defmat('SignDark', color='#1d2733', rough=0.5)
    defmat('SignBlue', color='#1f4f9c', rough=0.5)
    defmat('SignOrange', color='#e8731a', rough=0.5)
    defmat('SignYellow', color='#f0c21c', rough=0.5)
    defmat('SignGreen', color='#1f8a55', rough=0.5)
    defmat('MachineBlue', color='#2c5fa8', rough=0.45, metal=0.2)
    defmat('MachineGrey', color='#b9bdc2', rough=0.4, metal=0.5)
    defmat('CounterTop', color='#e4e1da', rough=0.35)
    defmat('ShopWarm', color='#c9a06a', rough=0.7)
    defmat('ShopRed', color='#b5412f', rough=0.6)
    defmat('ShopGreen', color='#3f7f55', rough=0.6)
    defmat('ShopShelf', color='#e9dfc9', rough=0.7)
    defmat('ClockFace', color='#f6f6f2', rough=0.4, emit='#f6f6f2', emit_strength=0.25)
    defmat('Black', color='#111214', rough=0.6)
    # Lights (their emissive strength is driven by the app at night).
    defmat('LightPanel', color='#fff6e6', rough=0.5, emit='#fff1d6', emit_strength=1.0)
    defmat('StreetLamp', color='#fff3d0', rough=0.5, emit='#ffe9b0', emit_strength=1.0)
    defmat('Screen', color='#0b1420', rough=0.3, emit='#3a6ea8', emit_strength=0.6)
    defmat('ShopGlow', color='#fff2d2', rough=0.6, emit='#ffe6b8', emit_strength=0.5)
    # City.
    for k in range(4):
        defmat('City%d' % k, tex='city%d' % k, emit_tex='city%d_e' % k, emit='#ffffff', emit_strength=1.0,
               rough=0.8, tile=1.0)
    defmat('CityRoof', color='#6f7275', rough=0.9)
    defmat('GarageConcrete', color='#b4b3ad', rough=0.85)
    defmat('SolarPanel', color='#1c3558', rough=0.22, metal=0.45)
    defmat('Water', color='#58777d', rough=0.12, metal=0.25)
    defmat('TraRoof', color='#66717b', rough=0.4, metal=0.55)
    defmat('TrussBlue', color='#6aa3b5', rough=0.5, metal=0.3)
