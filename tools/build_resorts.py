"""Build Pinehurst, Fairmont Banff Springs, TPC Sawgrass and Lofoten Links, one streamed asset per hole.

python tools/build_resorts.py <survey-directory> pinehurst2 [hole ...]
Use full OSM map exports for the areas below (including way nodes and
multipolygon members). NC OneMap grids use the same units as build_nc.
Banff uses Canadian MRDEM-30 and the Sentinel-2 true colour composite.
Sawgrass uses sawgrass-dem.npy (USGS 3DEP, 1 m, metres) and sawgrass-naip.jpg
(USDA NAIP, .5 m) in EPSG:26917. Lofoten uses Kartverket DTM in EPSG:25833,
lofoten-dem.tif at 1 m and lofoten-far-{6,30,150}.tif at those resolutions.
Each new course uses its own .osm file with the same basename as the course.
All coordinates in the pipeline are metres east and south of
the survey corner. The game never requests the source files.
"""

import itertools
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np
from build_nc import ROOT, canopy, markers_for, read_card
from course_lib import YD, b64, disk, raster, second_diff, sm
from parkland import build_park
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

SITES = {
    'hub': (639100, 3896450, 2200, 3200),
    'west': (637900, 3895500, 1800, 2100),
    'six': (640800, 3899900, 2250, 2900),
    'sev': (640000, 3896400, 2050, 2200),
    'eight': (638500, 3899100, 1700, 2100),
    'nine': (641100, 3896450, 2150, 2050),
    'ten': (639150, 3891650, 2250, 1600),
    'dhu': (639340, 3895232, 400, 400),
    'sawgrass': (461200, 3341850, 2000, 2200),
    'lofoten': (463500, 7582000, 2000, 1800),
    'bb': (600550, 5671050, 3000, 2450),
}
SURVEYS = {
    'pinehurst1': ('hub', 286113630),
    'pinehurst2': ('hub', 1358696570),
    'pinehurst3': ('west', 13969631),
    'pinehurst4': ('hub', 845405482),
    'pinehurst5': ('west', 13969631),
    'pinehurst6': ('six', 6383258),
    'pinehurst7': ('sev', 286194275),
    'pinehurst8': ('eight', 428977993),
    'pinehurst9': ('nine', 6388053),
    'pinehurst10': ('ten', 1554369793),
    'cradle': ('hub', 844710542),
    'thistle': ('dhu', 844709839),
    'banff': ('bb', 24306565),
    'tunnel': ('bb', 24306565),
    'sawgrass': ('sawgrass', 1783123),
    'lofoten': ('lofoten', 5314623),
}


def polygons(geom):
    return [p for p in getattr(geom, 'geoms', [geom]) if p.geom_type == 'Polygon' and p.area > 1]


def read_map(src, k):
    sources = (
        ['banff', 'banffnorth'] if k == 'bb' else ['club', 'west', 'east', 'pn6', 'pn8', 'pn10', 'south']
    )
    if k in ('sawgrass', 'lofoten'):
        sources = [k]
    xy = Transformer.from_crs(4326, {'bb': 26911, 'lofoten': 25833}.get(k, 26917), always_xy=True)
    e, north, w, h = SITES[k]

    def position(n):
        x, y = xy.transform(float(n.get('lon')), float(n.get('lat')))
        return x - e, north - y

    ways, tags, rel = {}, {}, {}
    for name in sources:
        root = ET.parse(src / (name + '.osm')).getroot()
        nodes = {n.get('id'): position(n) for n in root.findall('node')}
        for a in root.findall('way'):
            i = int(a.get('id'))
            if i in ways:
                continue
            p = np.array([nodes[q.get('ref')] for q in a.iter('nd')])
            if len(p) > 1:
                ways[i] = p
                tags[i] = {q.get('k'): q.get('v') for q in a.iter('tag')}
        for a in root.findall('relation'):
            tag = {q.get('k'): q.get('v') for q in a.iter('tag')}
            if tag.get('type') == 'multipolygon' and (
                'golf' in tag or tag.get('leisure') == 'golf_course' or tag.get('natural') == 'water'
            ):
                ids = [(int(q.get('ref')), q.get('role')) for q in a.iter('member') if q.get('type') == 'way']
                rel[int(a.get('id'))] = (tag, ids)
    survey = box(0, 0, w, h)
    areas = {}

    def rings(rows, inner):
        return unary_union(
            list(polygonize([ways[a] for a, role in rows if (role == 'inner') == inner and a in ways]))
        )

    for i, (tag, rows) in rel.items():
        geo = rings(rows, False).difference(rings(rows, True))
        if geo.intersects(survey):
            areas[i] = (tag, geo)
    paths, bridges, routes = [], [], []
    for i, g in tags.items():
        p = ways[i]
        if not g or not LineString(p).intersects(survey):
            continue
        if g.get('golf') == 'hole':
            if k != 'sawgrass' or g.get('name', '').startswith('Stadium'):
                routes.append((g.get('ref', ''), p))
        elif g.get('golf') in ('cartpath', 'path') or g.get('highway') in (
            'service',
            'path',
            'footway',
            'residential',
            'secondary',
            'tertiary',
        ):
            paths.append((p, 2.3 if g.get('highway') in ('path', 'footway') or g.get('golf') else 5.4))
            if g.get('bridge') == 'yes':
                bridges.append((p[0], p[-1]))
        elif len(p) >= 4 and (
            'golf' in g or 'building' in g or g.get('leisure') == 'golf_course' or g.get('natural') == 'water'
        ):
            areas[i] = (g, Polygon(p).buffer(0))
    return routes, areas, paths, bridges


# An original loop on the mapped putting green. Offsets are from
# (639540,3895032) in UTM 17N. The resort changes its cup positions.
PUTTS = [
    (-39, 18),
    (-31, 24),
    (-11, 35),
    (8, 37),
    (14, 29),
    (4, 14),
    (-11, 20),
    (-20, 15),
    (-3, 4),
    (17, 8),
    (29, -5),
    (46, -16),
    (36, -26),
    (12, -36),
    (-3, -27),
    (10, -18),
    (-7, -10),
    (-14, -4),
    (-32, 3),
]


def routing(course, card, routes, land, greens):
    lines, targets = {}, {}
    if course == 'thistle':
        path = [np.array([200.0 + x, 200.0 - y]) for x, y in PUTTS]
        for n, (a, b) in enumerate(itertools.pairwise(path), 1):
            assert land.contains(Point(b).buffer(7))
            lines[n] = np.array([a, b])
            targets['P', n] = Point(b).buffer(6.75)
        return lines, targets
    for ref, points in routes:
        if course in ('banff', 'tunnel'):
            if not ref.endswith('/18' if course == 'banff' else '/9'):
                continue
            n = int(ref.split('/')[0])
        else:
            if land.distance(Point(points[-1])) > 4:
                continue
            if course in ('pinehurst3', 'pinehurst5') and ('#5' in ref) != (course == 'pinehurst5'):
                continue
            n = int(ref.split()[0])
        end = Point(points[-1])
        gp = min(greens, key=lambda p: p.centroid.distance(end))
        assert gp.centroid.distance(end) < 15 and n not in lines, (course, n)
        targets['P', n] = gp
        par, _, *yd = card[n - 1]
        bends = list(LineString(points).simplify(3).coords)[1:-1] if par > 3 else []
        # Each tee aims around the same dogleg. Remove cartographic jogs
        # inside the tee complex, not real bends in the landing area.
        bends = [p for p in bends if Point(p).distance(gp.centroid) > 28]
        while bends and (course, n) != ('pinehurst9', 4):
            carry = min(yd) * YD - LineString([*bends, gp.centroid]).length
            if carry > 38 and np.linalg.norm(bends[0] - points[0]) > 50:
                break
            bends.pop(0)
        lines[n] = np.array([points[0], *bends, gp.centroid.coords[0]])
    assert sorted(lines) == list(range(1, len(card) + 1)), (course, sorted(lines))
    return lines, targets


def approach(line, par, n):
    # Where only the hole centreline is mapped, estimate a cut with a
    # wider landing area at the turn and a narrowed entrance to the green.
    route = LineString(line)
    start = 0.64 * route.length if par == 3 else min(100, route.length * 0.36)
    discs = []
    for s in np.linspace(start, route.length, 15):
        t = (s - start) / (route.length - start)
        width = 8 if par == 3 else 15.8 + 2.7 * np.sin(n + 11 * t) + 1.6 * np.cos(23 * t)
        p = route.interpolate(s)
        discs.append(p.buffer(width * (1 - 0.37 * sm(0.72, 1, t))))
    return (
        unary_union([a.union(b).convex_hull for a, b in itertools.pairwise(discs)])
        .buffer(4)
        .buffer(-4)
        .simplify(0.25)
    )


def grade_green(dem, poly, n, course):
    # Keep measured undulations. Ease coarse terrain where the base
    # survey predates the course, and shape low-resolution Canadian greens.
    x, y = poly.centroid.coords[0]
    a, b, c, d = poly.bounds
    i, j = int(2 * a) - 28, int(2 * b) - 28
    patch = dem[j : int(2 * d) + 28, i : int(2 * c) + 28]
    mask = np.zeros(patch.shape, 'u1')
    cv2.fillPoly(mask, [np.rint(np.asarray(poly.exterior.coords) * 2 - [i + 0.5, j + 0.5]).astype('i4')], 1)
    raw = cv2.GaussianBlur(patch, (0, 0), 3.0)
    z, u = np.indices(mask.shape)
    z, u = (z + j + 0.5) / 2 - y, (u + i + 0.5) / 2 - x
    inside = mask > 0
    gx, gy, h = np.linalg.lstsq(
        np.stack([u[inside], z[inside], np.ones(inside.sum())], 1), raw[inside], rcond=None
    )[0]
    slope = np.hypot(gx, gy)
    hills = np.hypot(*np.gradient(raw, 0.5))
    strength = max(sm(0.024, 0.046, slope), sm(0.055, 0.14, np.percentile(hills[inside], 90)))
    if course in ('banff', 'tunnel', 'pinehurst10'):
        strength = max(0.83, strength)
    if strength:
        dist = cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5) * 0.5
        tilt = min(1, 0.016 / max(slope, 1e-6)) * (gx * u + gy * z)
        contours = 0.064 * np.sin(0.22 * u + n) * np.cos(0.18 * z + 0.73 * n) + 0.031 * np.sin(0.26 * z + n)
        patch += (h + tilt + contours - patch) * strength * (1 - sm(1.3, 11, dist))


def sand_from_photo(rgb, land, greens, lines):
    """Supplement incompletely mapped bunkers using the pale sand
    signatures in the summer orthophoto near the shot corridors."""
    lum = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    pale = (lum > 167) & (rgb[..., 1].astype('f4') - rgb[..., 2] < 36)
    mask = cv2.morphologyEx(pale.astype('u1'), cv2.MORPH_OPEN, disk(1))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, disk(2))
    corridor = unary_union([LineString(line).buffer(46) for line in lines.values()]).intersection(land)
    for c in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        if 24 < cv2.contourArea(c) < 650 and cv2.arcLength(c, True) ** 2 < 58 * cv2.contourArea(c):
            p = Polygon(c[:, 0] + 0.5).buffer(0.9).simplify(0.55)
            if corridor.contains(p) and p.distance(greens) < 2:
                continue
            if corridor.contains(p):
                yield p


def make_trees(crowns, nc, canadian):
    # One seeded stem per canopy cell. Individual tree crowns still go
    # through parkland's clearance, visibility and density checks.
    gen = np.random.default_rng(812)
    y, x = np.mgrid[3 : crowns.shape[0] - 3 : 7, 3 : crowns.shape[1] - 3 : 7]
    x += gen.integers(-3, 4, x.shape)
    y += gen.integers(-3, 4, y.shape)
    sel = crowns[y, x] > 4
    x, y = x[sel], y[sel]
    evergreen = (nc[y, x, 1] > nc[y, x, 2]) | (gen.random(x.size) < (0.91 if canadian else 0.45))
    height = np.clip(crowns[y, x] * gen.uniform(0.79, 1.15, x.size), 4, 31)
    radius = height * gen.uniform(0.14, 0.23, x.size) * np.where(evergreen, 0.86, 1.1)
    return np.column_stack([x + 0.5, y + 0.5, height, radius, np.where(evergreen, 1, 3)])


def canadian_grid(src, e, north, w, h, res):
    import rasterio
    from rasterio.warp import Resampling, reproject

    grid = np.empty((h, w), 'f4')
    with rasterio.open(src / 'bb-mrdem-30.tif') as data:
        reproject(
            rasterio.band(data, 1),
            grid,
            src_transform=data.transform,
            src_crs=data.crs,
            dst_transform=rasterio.transform.from_origin(e, north, res, res),
            dst_crs='EPSG:26911',
            resampling=Resampling.bilinear,
        )
    return grid


def banff_ground(src):
    e, north, w, h = SITES['bb']
    raw = canadian_grid(src, e, north, w, h, 1)
    # The golf window has 2 mm precision. Taper only steep off-course
    # terrain into the overlapping full-height Rocky Mountains mesh.
    raw = np.maximum(raw, 1341)
    raw = np.where(raw > 1410, 1410 + 46 * np.tanh((raw - 1410) / 46), raw)
    z, x = np.indices(raw.shape, dtype='f4')
    raw += 0.22 * np.sin(0.081 * x) * np.cos(0.074 * z) + 0.095 * np.sin(0.166 * z - 0.033 * x)
    # The 30 m cells merge the lookouts over the pond and river with the
    # valley floor. Reconstruct the two elevated tee shelves above them.
    for u, v, height in [(2518, 1235, 1366), (219, 1993, 1374)]:
        r = np.hypot(x - u, z - v)
        raw += np.maximum(0, height - raw) * (1 - sm(21, 58, r))
    # Devil's Cauldron has a descending sequence of tee shelves above
    # the water. Preserve the sightline from both back teeing grounds.
    along = 0.769 * (x - 2507) + 0.64 * (z - 1226)
    across = 0.64 * (x - 2507) - 0.769 * (z - 1226)
    shelf = 1366 - 4.9 * sm(7, 21, along) - 10.2 * sm(29, 68, along)
    raw += (shelf - raw) * (1 - sm(13, 32, np.abs(across))) * sm(-25, -6, along) * (1 - sm(70, 90, along))
    dem = cv2.resize(raw, (2 * w, 2 * h), interpolation=cv2.INTER_CUBIC)
    tile = np.load(src / 'bb-v.npy')[:, 25:270, 25:325].transpose(1, 2, 0)
    rgb = np.clip(tile.astype('f4') * 2.1, 0, 255).astype('u1')
    nc = cv2.resize(rgb[:, :, ::-1], (w, h), interpolation=cv2.INTER_LINEAR)
    return dem, nc, cv2.resize(rgb, (w * 2, h * 2), interpolation=cv2.INTER_LINEAR)


def rockies(src):
    # Share the same mountain skyline between all 27 holes. Two levels
    # preserve the local valley and distant ridges without a huge mesh.
    levels = []
    for half, res, step in [(2160, 12, 0.25), (10800, 60, 1)]:
        e, north = 602050 - half, 5669825 + half
        grid = canadian_grid(src, e, north, 360, 360, res)
        assert grid.min() > 1000
        elevation = cv2.resize(grid, (180, 180), interpolation=cv2.INTER_AREA)
        slope = np.hypot(*np.gradient(elevation, res * 2))
        rock = np.maximum(sm(1970, 2330, elevation), sm(0.43, 0.8, slope))
        snow = sm(2490, 2880, elevation + 110 * np.sin(elevation * 0.055)) * (1 - sm(0.42, 1.2, slope))
        rgb = [65, 99, 81] + rock[..., None] * [89, 56, 73]
        rgb += snow[..., None] * ([230, 238, 247] - rgb)
        delta = np.diff(np.rint(rgb / 4).astype('i2'), axis=1, prepend=0)
        levels.append(
            {
                'e0': e,
                'n0': north,
                'res': res,
                'w': 360,
                'h': 360,
                'q': step,
                'H': second_diff(np.rint((grid - 1340) / step)),
                'cw': 180,
                'rgb': b64(delta.astype('u1').transpose(2, 0, 1)),
            }
        )
    data = json.dumps({'levels': levels}, separators=(',', ':'))
    (ROOT / 'js/data/course-banff-far.js').write_text(
        "(globalThis.COURSE_DATA ??= {})['banff-far'] = " + data + ';\n', encoding='utf8', newline='\n'
    )


def island_ground(src):
    import tifffile
    raw = tifffile.imread(src / 'lofoten-dem.tif')
    # North of the course the DTM meets the tidal inlet at sea level.
    contours, _ = cv2.findContours((raw < .18).astype('u1'), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    ocean = unary_union([
        Polygon(c[:, 0] + .5).buffer(0).simplify(.65) for c in contours if cv2.contourArea(c) > 25
    ])
    dem = cv2.resize(raw, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    # Use relief and exposure to tint the heath without using aerial photography.
    slope = np.hypot(*np.gradient(raw))
    fescue = sm(0, 14, raw) * (1 - sm(.12, .48, slope))
    rgb = [149, 139, 114] + fescue[..., None] * [-38, 2, -33]
    noise = np.random.default_rng(61).normal(0, 13, (170, 190)).astype('f4')
    rgb = (rgb + cv2.resize(noise, raw.shape[::-1])[..., None]).astype('u1')
    return dem, rgb[:, :, ::-1].copy(), cv2.resize(rgb, None, fx=2, fy=2), ocean


def island_views(src):
    import tifffile
    levels = []
    for res, step in [(6, .125), (30, .5), (150, 1)]:
        grid = tifffile.imread(src / f'lofoten-far-{res}.tif')
        assert grid.shape == (360, 360) and np.isfinite(grid).all()
        elevation = cv2.resize(grid, (180, 180), interpolation=cv2.INTER_AREA)
        slope = np.hypot(*np.gradient(elevation, res * 2))
        rock = np.maximum(sm(120, 340, elevation), sm(.18, .58, slope))
        snow = sm(620, 900, elevation) * (1 - sm(.45, .78, slope))
        rgb = [118, 145, 96] + rock[..., None] * [34, 12, 69]
        rgb += snow[..., None] * ([236, 242, 250] - rgb)
        delta = np.diff(np.rint(rgb / 4).astype('i2'), axis=1, prepend=0)
        levels.append(dict(e0=464500 - 180*res, n0=7581100 + 180*res,
                           res=res, w=360, h=360, q=step, H=second_diff(np.rint(grid/step)),
                           cw=180, rgb=b64(delta.astype('u1').transpose(2, 0, 1))))
    data = json.dumps({'levels': levels}, separators=(',', ':'))
    (ROOT / 'js/data/course-lofoten-far.js').write_text(
        "(globalThis.COURSE_DATA ??= {})['lofoten-far'] = " + data + ';\n', encoding='utf8', newline='\n'
    )


def build(src, course, numbers=()):
    cv2.setNumThreads(1)
    if course == 'lofoten' and (not numbers or 'far' in numbers):
        island_views(src)
        if numbers == ['far']:
            return
        numbers = [n for n in numbers if n != 'far']
    if course == 'banff' and (not numbers or 'far' in numbers):
        rockies(src)
        if numbers == ['far']:
            return
        numbers = [n for n in numbers if n != 'far']
    tees, card = read_card(course)
    k, parcel = SURVEYS[course]
    e, north, w, h = SITES[k]
    routes, areas, roads, bridges = read_map(src, k)
    land = areas[parcel][1]
    survey = box(0, 0, w, h)

    def features(key, value):
        return [
            p
            for g, geo in areas.values()
            if g.get(key) == value and geo.distance(land) < 175
            for p in polygons(geo.intersection(survey))
        ]

    greens = features('golf', 'green')
    lines, targets = routing(course, card, routes, land, greens)
    shapes = {kind: [] for kind in ('green', 'tee', 'practice', 'fairway', 'bunker', 'road', 'building')}
    shapes['road'] = roads

    def add(kind, geom):
        for p in polygons(geom):
            shapes[kind].append(
                [('outer', np.array(p.exterior.coords))]
                + [('inner', np.array(q.coords)) for q in p.interiors if Polygon(q).area > 3]
            )

    buildings = [
        geo.intersection(survey)
        for g, geo in areas.values()
        if g.get('building') and geo.distance(land) < 125
    ]
    for p in buildings:
        add('building', p)
    for gp in greens:
        add('green', gp)
    fair = features('golf', 'fairway')
    for p in fair:
        add('fairway', p)
    mapped = unary_union(fair)
    for n, line in lines.items():
        route = LineString(line)
        if course != 'thistle' and route.intersection(mapped).length < 0.26 * route.length:
            add('fairway', approach(line, card[n - 1][0], n))
    if k == 'bb':
        datum = 1340
        dem, nc, naip = banff_ground(src)
    elif k == 'sawgrass':
        # Local vertical origin below the low lake levels. All heights,
        # including the pond surfaces and bridges, share this reference.
        datum = -3
        elev = np.load(src / 'sawgrass-dem.npy')
        dem = cv2.resize(elev, (2*w, 2*h), interpolation=cv2.INTER_CUBIC)
        naip = cv2.cvtColor(cv2.imread(str(src / 'sawgrass-naip.jpg')), cv2.COLOR_BGR2RGB)
        nc = cv2.resize(naip[:, :, ::-1], (w, h), interpolation=cv2.INTER_AREA)
    elif k == 'lofoten':
        datum = 0
        dem, nc, naip, ocean = island_ground(src)
    else:
        datum = 95
        survey_key = 'hub' if k == 'dhu' else k
        dem = np.load(src / (survey_key + '-dem.npy')) * (1200 / 3937)
        nc = cv2.imread(str(src / (survey_key + '-nc.jpg')))
        photo = cv2.imread(str(src / (survey_key + '-naip.jpg')))
        if k == 'dhu':
            du, dv = e - SITES['hub'][0], SITES['hub'][1] - north
            dem = dem[2 * dv : 2 * (dv + h), 2 * du : 2 * (du + w)].copy()
            nc = nc[dv : dv + h, du : du + w].copy()
            photo = photo[2 * dv : 2 * (dv + h), 2 * du : 2 * (du + w)]
        naip = cv2.cvtColor(cv2.resize(photo, (2 * w, 2 * h)), cv2.COLOR_BGR2RGB)
    assert dem.shape == (h * 2, w * 2) and nc.shape[:2] == (h, w)
    rgb = cv2.resize(naip, (w, h), interpolation=cv2.INTER_AREA)
    if k == 'dhu':
        # Preserve one continuous surface across all 18 putts.
        grade_green(dem, land, 1, course)
    else:
        for (_, n), gp in targets.items():
            grade_green(dem, gp, n, course)
    green_mask = unary_union(greens).buffer(2.25)
    sand = features('golf', 'bunker')
    if k in ('west', 'sev'):
        sand.extend(sand_from_photo(rgb, land, green_mask, lines))
    sand_mask = unary_union(sand).difference(green_mask)
    if course == 'pinehurst4':
        # The waste area wraps around both ends of the tee complexes.
        # Cut out room for the back pads at their scorecard distances.
        for n in (3, 16):
            line = lines[n]
            d = card[n - 1][2] * YD - LineString(line[1:]).length
            direction = line[0] - line[1]
            back = line[1] + d * direction / np.linalg.norm(direction)
            sand_mask = sand_mask.difference(LineString([back, line[0]]).buffer(9.5))
    add('bunker', sand_mask)
    lakes = unary_union(features('natural', 'water')).difference(green_mask.buffer(2.2))
    if k == 'lofoten':
        lakes = lakes.union(ocean.difference(green_mask.buffer(2.2)))
    avoid = unary_union([lakes, sand_mask, green_mask, *buildings])
    mapped_tees = features('golf', 'tee')
    # No. 8's forward tee complex on 14 is around the lake from the tips.
    aims = (
        {(14, t): np.array([708.0, 1639.0] if t == 'red' else [606.0, 1641.0]) for t in tees[1:]}
        if k == 'eight'
        else {}
    )
    if k == 'lofoten':
        # The two shorter tees on 5 sit across the pool from the tips.
        aims.update({(5, 'blue'): np.array([797, 841]), (5, 'red'): np.array([777, 879])})
    if k == 'eight':
        aims[16, 'red'] = np.array([545.0, 1142.0])
    if k == 'nine':
        aims.update({(2, t): np.array([450.0, 1075.0]) for t in ('red', 'goldenbear', 'yellow')})
    if k == 'dhu':
        markers = {n: {tees[0]: line[0]} for n, line in lines.items()}
        pads = {}
    else:
        common = {n: line for n, line in lines.items() if (course, n) != ('pinehurst9', 4)}
        markers, pads = markers_for(k, common, tees, card, mapped_tees, avoid, dem, nc, aims=aims)
        if course == 'pinehurst9':
            # The two 274-yard starts are beyond the dogleg and lake.
            markers[4], pads[4] = {}, []
            for j, t in enumerate(tees):
                row = card[3][:2] + [card[3][2 + j]]
                route = lines[4][1:] if row[-1] == 274 else lines[4]
                m, p = markers_for(k, {4: route}, [t], card[:3] + [row], mapped_tees, avoid, dem, nc)
                markers[4].update(m[4])
                pads[4].extend(p[4])
    all_pads = unary_union([p for row in pads.values() for p in row])
    add('tee', all_pads)
    for p in mapped_tees:
        if p.distance(avoid) > 2:
            add('tee', p)
    extensions = [
        LineString([tee, *line[1:]]).buffer(13) for i, line in lines.items() for tee in markers[i].values()
    ]
    own = unary_union([land, all_pads.buffer(7), *extensions])
    boundary = np.zeros((h, w), 'u1')
    for p in polygons(own):
        cv2.fillPoly(boundary, [np.rint(p.exterior.coords).astype('i4')], 1)
    wet = np.zeros_like(dem, bool)
    level = np.full_like(dem, np.nan)
    ponds = []
    for poly in polygons(lakes):
        if poly.area < 14:
            continue
        a, b, c, d = poly.bounds
        i, j = int(a * 2), int(b * 2)
        cut = np.s_[j : int(d * 2) + 1, i : int(c * 2) + 1]
        mask = np.zeros(dem[cut].shape, 'u1')
        for ring in (poly.exterior, *poly.interiors):
            pts = np.rint(np.array(ring.coords) * 2 - [i + 0.5, j + 0.5]).astype('i4')
            cv2.fillPoly(mask, [pts], int(ring == poly.exterior))
        cells = mask > 0
        if not cells.any():
            continue
        y = 0 if k == 'lofoten' and poly.intersects(ocean) else float(np.median(dem[cut][cells]))
        wet[cut] |= cells
        level[cut][cells] = y
        ponds.append((poly.buffer(1.2).simplify(0.35), y))
    if k == 'bb':
        # A 30 m elevation sample can span both banks. Bring the land to
        # the water's edge without cliffs or submerged forward tee pads.
        shore = wet[::2, ::2].astype('u1')
        dist, labels = cv2.distanceTransformWithLabels(1 - shore, cv2.DIST_L2, 5)
        heights = np.zeros(labels.max() + 1, 'f4')
        heights[labels[shore > 0]] = level[::2, ::2][shore > 0]
        bank = heights[labels] + 0.16 * dist + 0.18
        low = cv2.resize(dem, (w, h), interpolation=cv2.INTER_AREA)
        strength = np.where(low < bank, 1 - sm(14, 43, dist), 1 - sm(1, 21, dist))
        protected = raster(shapes['green'], w, h, np.asarray, 1, 1)
        strength *= sm(3, 13, cv2.distanceTransform((protected < 0.1).astype('u1'), cv2.DIST_L2, 5))
        dem += cv2.resize(((bank - low) * strength).astype('f4'), (2 * w, 2 * h))
    crowns = np.zeros((h, w), 'f4') if k == 'lofoten' else canopy(nc, rgb)
    cut = raster(
        shapes['green'] + shapes['tee'] + shapes['fairway'] + shapes['building'] + shapes['bunker'],
        w,
        h,
        np.asarray,
        1,
        1,
    )
    crowns[(cv2.dilate(cut, disk(3)) > 0.1) | wet[::2, ::2]] = 0
    for i, line in lines.items():
        for p in markers[i].values():
            cv2.polylines(crowns, [np.rint(np.vstack([p, line[1:]])).astype('i4')], False, 0, 17)
    trees = make_trees(crowns, nc, k == 'bb')
    if k == 'sawgrass':
        # Maritime live oaks, pines and scattered palmettos.
        rng = np.random.default_rng(17)
        trees[:, 4] = rng.choice([0, 1, 4], size=len(trees), p=[.54, .38, .08])
        palms = trees[:, 4] == 4
        trees[palms, 2] = np.minimum(13, trees[palms, 2])
        trees[palms, 3] = trees[palms, 2] * .21
    windows = {i: (135, 145, 70) for i in lines} if course == 'cradle' else {}
    if k == 'dhu':
        windows = {i: (107, 120, 104) for i in lines}
    print(
        course,
        len(lines),
        'holes,',
        len(ponds),
        'ponds,',
        len(shapes['bunker']),
        'bunkers,',
        len(trees),
        'trees',
        flush=True,
    )
    build_park(
        course,
        (e, north, w, h, datum),
        (70, 70, w - 140, h - 140),
        ROOT,
        numbers or sorted(lines),
        card,
        tees,
        lines,
        pads,
        targets,
        shapes,
        dem,
        crowns,
        np.zeros_like(crowns),
        nc,
        naip,
        rgb.astype('f4'),
        wet,
        level,
        ponds,
        land,
        [],
        bridges,
        [],
        windows,
        boundary=boundary,
        origin=tees[0],
        markers=markers,
        protect_fringe=True,
        region_name={'lofoten': 'coast', 'sawgrass': 'range'}.get(k, 'piedmont'),
        tree_points=trees,
    )


if __name__ == '__main__':
    build(Path(sys.argv[1]), sys.argv[2], sys.argv[3:])
