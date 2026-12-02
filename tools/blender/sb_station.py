"""Assembles the station model from its parts and defines the preview shots."""
import sb_concourse
import sb_envelope
import sb_ground
import sb_platform
import sb_site
import sb_transit

ALL = ('site', 'ground', 'concourse', 'platform', 'envelope', 'roof')

SHOTS = {
    'a_aerial_west': ((-230, 150, -330), (0, 10, 0), 32),
    'b_aerial_east': ((260, 120, 300), (0, 10, 10), 32),
    'c_west_plaza': ((60, 9, -110), (-5, 12, -25), 28),
    'd_east_dropoff': ((95, 11.5, 41), (-10, 9, 28), 24),
    'e_entrance_4b': ((-30, 9.2, -44), (-15, 10, -25), 26),
    'f_platform': ((-150, 16.7, 15.8), (0, 17.5, 16.5), 22),
    'g_platform_edge': ((60, 16.8, 19.3), (120, 17.5, 12), 20),
    'h_concourse': ((-26, 8.7, 3), (40, 9.3, -2), 18),
    'i_concourse_paid': ((38, 8.8, -6), (95, 9.5, 12), 18),
    'j_roof_under': ((-40, 16.6, 27.5), (30, 24, 20), 18),
    'k_ground_bus': ((-110, 3, -52), (-60, 4, -24), 24),
    'l_south_hall': ((-128, 8.7, 6), (-90, 9.0, 0), 18),
    'm_mrt': ((-150, 14, -75), (-232, 11, -118), 24),
    'n_garage': ((70, 22, 125), (-20, 8, 70), 26),
    'o_lobby': ((-92, 1.7, 10), (-50, 2.6, -6), 18),
    'p_ramp': ((205, 9, 60), (120, 4, 33), 26),
    'q_truss': ((-400, 34, -110), (-510, 16, 0), 30),
    'r_solar': ((140, 16, 118), (90, 2, 72), 26),
}


def build(b, L, only=None):
    parts = set(only) if only else set(ALL)
    rf = sb_envelope.Roof(L)
    if 'site' in parts:
        sb_site.build(b, L)
        sb_transit.build(b, L)
    if 'ground' in parts:
        sb_ground.build(b, L)
    if 'concourse' in parts:
        sb_concourse.build(b, L)
    if 'platform' in parts:
        sb_platform.build(b, L, rf.bottom)
    env = []
    if 'envelope' in parts:
        env.append('parapet')
    if 'roof' in parts:
        env += ['frame', 'skin']
    if env:
        sb_envelope.build(b, L, rf, env)
    return SHOTS
