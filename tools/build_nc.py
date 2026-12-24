"""Build five NC courses: python tools/build_nc.py <sources> <br|oh|ch|tw|kh> [hole ...].

Local survey coordinates are metres east and south from the EPSG:26917 corner.
Inputs per survey k, from December 2026 (not needed by the game):
  k.osm       OSM /api/0.6/map XML covering the survey, © OpenStreetMap
              contributors, ODbL. Include complete ways at the boundaries.
  k-dem.npy   float32 NC OneMap Elevation/DEM03, US survey feet, 0.5 m cells
  k-nc.jpg    NC OneMap Imagery/Orthoimagery_Latest, 1 m cells
  k-naip.jpg  USDA NAIP via USGSNAIPImagery bands 0,1,2, 0.5 m cells
For the three rasters use ImageServer/exportImage, bboxSR=imageSR=26917,
bbox=e,n-height,e+width,n from SURVEYS. Stitch tiles without rescaling.
Scorecards come from js/course.js. Routing corrections, hazards and outlines
below are measurements/estimates from the club maps, orthoimages and terrain.
"""
from pathlib import Path
import json
import subprocess
import sys
import xml.etree.ElementTree as ET

import cv2
import numpy as np
from pyproj import Transformer
from scipy import ndimage as nd
from shapely import affinity
from shapely.geometry import Point, LineString, Polygon, box
from shapely.ops import unary_union

from course_lib import YD, disk, raster, b64, second_diff
from parkland import build_park

ROOT = Path(__file__).resolve().parents[1]
# name, west, north, width, height, local height datum (metres)
SURVEYS = {
    'br': ('blowingrock', 439550, 3998950, 1800, 1800, 1050),
    'oh': ('oldehomeplace', 577550, 3988400, 1250, 1550, 230),
    'ch': ('countryhills', 621250, 4003050, 1050, 1250, 190),
    'tw': ('tanglewood', 552200, 3983750, 2050, 1150, 180),
    'kh': ('keithhills', 702750, 3920650, 1750, 2750, 10),
}

# Olde Homeplace has mapped greens but no numbered centrelines. Back tee,
# bends and green way as identified from the club's two-sided scorecard.
OLDE = [
    (1520373071, [(326,1183), (410,1078)]),
    (1520373083, [(474,918), (720,795)]),
    (1520373090, [(935,856)]),
    (1520373098, [(900,704), (714,736)]),
    (1520415486, [(623,670), (707,474), (735,327)]),
    (1520415494, [(807,313), (788,546)]),
    (1520874628, [(483,704)]),
    (1520874624, [(255,887), (449,784)]),
    (1520874641, [(624,769), (387,899)]),
    (1520874646, [(465,1266), (666,1237)]),
    (1520874650, [(972,1224), (802,1157)]),
    (1520874654, [(588,1140)]),
    (1520935522, [(700,1062)]),
    (1520935527, [(582,940), (790,932)]),
    (1520935532, [(935,866), (765,868)]),
    (1520935537, [(651,971), (850,1074)]),
    (1520935542, [(1147,1209), (970,1330)]),
    (1520935547, [(852,1379), (609,1340)]),
]

# Incomplete or out-of-date hole lines. A missing line can include the green.
LINES = {
    'br': {1: [(654,1285),(415,1120),(314,1005)],
           5: [(976,1552),(827,1385),(813,1300)],
           10: [(1157,660),(1011,672)],
           12: [(1603,891),(1528,713),(1386,701)],
           13: [(1453,662),(1246,644),(1133,656)]},
    'tw': {8: [(361,369),(645,344),(888,338)],
           15: [(1407,895),(1649,775),(1713,728)]},
    'kh': {11: [(1505,1510),(1486,1738),(1405,1814)],
           14: [(1038,2428),(1210,2540)],
           20: [(815,777),(629,656),(482,650)],
           27: [(799,518),(977,634),(1181,763)]}
}
# Green footprints missing from OSM. Axes and heading are measured in plan.
GREENS = {
    'br': {10:(1011,672,15,11,4), 12:(1386,701,32,11,2), 13:(1133,656,13,11,4)},
    'kh': {10:(1456,1517,9,17,8), 11:(1405,1814,15,10,-5),
           12:(1054,1867,14,11,7), 13:(1071,2386,14,9,39),
           14:(1210,2541,11,14,-28), 15:(1388,2183,16,9,-24),
           16:(1346,1864,12,14,29), 17:(1443,1647,10,16,-15),
           18:(1355,1227,19,11,18)}
}
# Bunker and water outlines missing in the map. Radii along/across, angle.
SAND = {
    'br': [(960,1565,12,4,21),(969,1576,7,3,90),(867,1373,11,4,-69),
           (870,1381,8,3,37),(886,1360,5,3,12),(828,1050,7,3,60),
           (848,1108,5,3,23),(837,1088,4,3,12),(867,730,6,3,-21),
           (1103,605,5,3,21),(1125,612,12,2,15),(1020,687,8,2,-17),
           (1026,666,2,2,0),(1518,815,7,2,28),(1409,718,12,3,-12),
           (1374,715,16,2,16),(1499,687,8,3,10),(1037,425,4,3,0),
           (1038,413,5,3,72),(1027,283,6,4,20),(998,270,10,3,63),
           (981,419,9,4,88),(952,391,8,3,-48),(603,748,7,4,65),
           (599,789,5,3,-49),(824,1189,8,4,41),(842,1199,8,4,-30)],
    'oh': [(756,530,24,3,-75)],
    'kh': [(1471,1512,8,4,77),(1428,1506,5,3,14),(1405,1794,8,3,-28),
           (1409,1831,6,3,29),(1067,1852,5,2,5),(1059,1886,6,3,2),
           (1064,2395,7,3,42),(1080,2378,10,3,44),(1218,2529,6,2,12),
           (1396,2197,8,3,-54),(1364,2169,7,4,8),(1350,1888,13,5,-20),
           (1330,1859,8,4,-47),(1430,1663,9,3,79),(1452,1643,8,3,50),
           (1372,1249,10,4,-65),(1340,1241,6,3,64)]
}
LAKES = {
    'br': [[(782,1316),(792,1302),(817,1306),(830,1323),(832,1344),(824,1347),
            (811,1339),(805,1337),(794,1336),(783,1328)]],
    'tw': [[(1144,578),(1178,569),(1212,565),(1254,556),(1247,569),
            (1222,576),(1179,581),(1152,582)]],
}
# Mowing strips where fairways aren't mapped. Samples give centre and half-width.
CUTS = {
    'br': [[(534,1200,17),(457,1150,19),(386,1109,19),(340,1044,12)],
           [(1033,667,11),(1059,662,10)],[(1157,656,12),(1233,643,15),(1271,646,9)]],
    'tw': [[(500,356,14),(618,343,19),(748,351,15),(825,345,14),(866,348,9)]],
    'ch': [[(796,780,11),(788,651,15),(788,501,14)],
           [(655,605,11),(636,532,14),(624,494,10)],
           [(563,466,11),(564,351,14),(571,251,10)],
           [(275,934,12),(342,980,14),(397,990,10)]],
    'kh': [[(739,1957,12),(786,2016,13),(842,2053,9)],
           [(930,2156,12),(941,2270,15),(976,2340,10)],
           [(996,2241,14),(976,2132,17),(950,1955,11)],
           [(952,1648,11),(1052,1585,14),(1091,1520,11)],
           [(1485,1299,15),(1490,1394,15),(1463,1494,12)],
           [(1495,1640,12),(1474,1731,17),(1418,1794,11)],
           [(1260,1836,11),(1196,1863,12),(1072,1866,10)],
           [(1053,2069,12),(1081,2188,16),(1076,2290,14),(1071,2363,10)],
           [(1330,2416,10),(1344,2300,16),(1379,2200,10)],
           [(1354,2045,12),(1334,1961,13),(1344,1883,10)],
           [(1385,1517,14),(1413,1380,18),(1396,1302,14),(1378,1260,11)],
           [(334,445,14),(450,480,20),(499,517,10)],
           [(953,413,18),(1041,408,19),(1150,439,13),(1221,433,9)],
           [(1002,546,15),(890,483,17),(806,459,9)],
           [(913,594,17),(1006,653,20),(1100,741,14),(1159,762,10)]]
}

def oval(x, y, width, depth, angle):
    shape = affinity.scale(Point(x, y).buffer(1, quad_segs=10), width, depth)
    return affinity.rotate(shape, angle)

def read_card(course):
    js = "console.log(JSON.stringify(require('./js/course.js').list))"
    courses = json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))
    catalog = {c['id']: c for c in courses}
    if course == 'keithhills':
        c = catalog['keithorange']
        holes = c['holes'] + catalog['keithwhite']['holes'][:9]
    else:
        c = catalog[course]
        holes = c['holes']
    tees = [t['key'] for t in c['tees']]
    return tees, [[h['par'], h['hcp'], *(h['yards'][t] for t in tees)] for h in holes]

def read_map(path, west, north):
    doc = ET.parse(path).getroot()
    transform = Transformer.from_crs(4326, 26917, always_xy=True)
    nodes = {}
    for a in doc.iter('node'):
        x, y = transform.transform(float(a.get('lon')), float(a.get('lat')))
        nodes[a.get('id')] = (x - west, north - y)
    ways, tags = {}, {}
    for w in doc.iter('way'):
        key = int(w.get('id'))
        ways[key] = np.array([nodes[a.get('ref')] for a in w.iter('nd')])
        tags[key] = {t.get('k'):t.get('v') for t in w.iter('tag')}
    return ways, tags

def routes(k, ways, tags, card):
    if k == 'oh':
        lines = {i: np.array([*p, Polygon(ways[g]).centroid.coords[0]])
                 for i,(g,p) in enumerate(OLDE,1)}
    else:
        lines = {}
        for i,tag in tags.items():
            if tag.get('golf') != 'hole':
                continue
            if k == 'tw' and not Polygon(ways[1104673360]).contains(Point(ways[i].mean(0))):
                continue
            n = int(tag['ref'])
            if k == 'kh':
                # Orange / Black / White, nine holes each.
                n += 18 if i < 1249164265 else 9 if i >= 1249164274 else 0
            lines[n] = ways[i]
    for n,p in LINES.get(k,{}).items():
        lines[n] = np.array(p, float)
    assert set(lines) == set(range(1, len(card)+1))
    mapped = [Polygon(ways[i]).buffer(0) for i,v in tags.items()
              if v.get('golf')=='green' and len(ways[i])>3]
    greens = {}
    for n,line in lines.items():
        if n in GREENS.get(k,{}):
            green = oval(*GREENS[k][n])
        else:
            end = Point(line[-1])
            green = min(mapped,key=lambda p: p.centroid.distance(end))
            assert end.distance(green.centroid) < 20, (k,n)
        greens['P',n] = green
        # Keep doglegs, losing the tiny wiggles and tee-to-tee segments
        # which would otherwise turn the player's default aim sideways.
        line[-1] = green.centroid.coords[0]
        par, _, *yards = card[n-1]
        bends = [] if par == 3 else [p for p in line[1:-1]
            if np.linalg.norm(p-line[0]) > max(90, (max(yards)-min(yards))*YD+20)
            and np.linalg.norm(p-line[-1]) > 35]
        lines[n] = np.array(LineString([line[0], *bends, line[-1]]).simplify(4).coords)
    return lines, greens

# Keep forced carries on the correct side of the water. These forward pads
# sit off the back-tee line. Values are sight points from the first bend.
AIMS = {
    'br': {(10,'gold'):(1157,675), (10,'blue'):(1110,671), (10,'white'):(1126,677), (10,'red'):(1115,674),
           (2,'red'):(253,988),(9,'white'):(909,698),(9,'red'):(923,657),
           (12,'red'):(1566,798),(12,'blue'):(1578,836),(12,'white'):(1578,836)},
    'oh': {(17,'red'):(978,1320),(17,'gray'):(1011,1284)},
    'tw': {(5,'white'):(667,652),(5,'red'):(667,652),(5,'black'):(667,652)},
}

def markers_for(k, lines, tees, card, tee_pads, avoid, dem, winter):
    # Search an arc around the first landing area at the scorecard distance.
    # Prefer mapped pads, level grass and the original bearing, in that order.
    markers, pads = {}, {}
    for n, line in lines.items():
        target = line[1]
        dist = np.linalg.norm(np.diff(line[1:], axis=0), axis=1).sum()
        pads[n], markers[n] = [], {}
        near = [p for p in tee_pads if Point(line[0]).distance(p)<145]
        for tee,yd in zip(tees,card[n-1][2:]):
            reach = yd*YD - dist
            assert reach > 10, (k,n,tee,reach)
            guide = AIMS.get(k,{}).get((n,tee),line[0])
            a = np.arctan2(*(guide-target)[::-1])
            offset = np.arange(-36,37,dtype=float)
            angle = a + offset/reach
            direction = np.column_stack([np.cos(angle), np.sin(angle)])
            pts = target + reach*direction
            # Check a 5 m cross for slope, and a 7 m pad for hazard clearance.
            x,y = pts.T
            ht = np.array([dem[((y+dy)*2).astype(int),((x+dx)*2).astype(int)]
                           for dx,dy in [(0,0),(2,0),(-2,0),(0,2),(0,-2)]])
            shade = np.maximum(0,130-winter[y.astype(int),x.astype(int)].mean(axis=1))
            cost = abs(offset)*.24 + np.ptp(ht,axis=0)*7 + shade*.055
            for j,p in enumerate(pts):
                pt = Point(p)
                if avoid.distance(pt)<5.8:
                    cost[j] += 200
                if near:
                    cost[j] += min(8,min(pad.distance(pt) for pad in near)*1.8)
            j = cost.argmin()
            assert cost[j]<150, (k,n,tee,'no safe tee',pts[j])
            center = markers[n][tee] = pts[j]
            d = direction[j]*4
            pads[n].append(LineString([center-d,center+d]).buffer(4,cap_style=2))
    return markers,pads

def mapped_land(k, ways, lines):
    if k == 'oh':
        return unary_union([LineString(p).buffer(38) for p in lines.values()]).buffer(12).buffer(-12)
    keys = {'br':[342999479,342999478], 'ch':[844109202],
            'tw':[1104673360], 'kh':[429792857,429792856,429792864]}[k]
    return unary_union([Polygon(ways[i]).buffer(0) for i in keys])

def canopy(nc, summer):
    # Estimate the canopy footprint from texture in leaf-on and leaf-off
    # orthophotos. Preserve individual gaps and allow higher trees in woods.
    lum = cv2.cvtColor(summer,cv2.COLOR_RGB2GRAY).astype('f4')
    winter = cv2.cvtColor(nc,cv2.COLOR_BGR2GRAY).astype('f4')
    blur = lambda a: cv2.GaussianBlur(a,(9,9),1.6)
    texture = np.sqrt(np.maximum(0,blur(lum*lum)-blur(lum)**2))
    mask = (blur(winter)<145) & ((blur(lum)<92) | ((texture>12)&(blur(lum)<128)))
    density = cv2.GaussianBlur(mask.astype('f4'),(23,23),4)
    depth = cv2.distanceTransform(mask.astype('u1'),cv2.DIST_L2,5)
    height = (5+9*density+np.minimum(depth,6)+np.minimum(texture*.16,5))
    return np.where(mask,height,0).astype('f4')

def mountain_views(src):
    """Two concentric NC OneMap grids for the skyline, local heights in metres.

    Use the same DEM and winter image services with a 300x300 export for
    each square. The outer grid includes the valleys below the local datum.
    """
    levels = []
    for name,half,res,step in [('valley',1800,12,.25), ('blueridge',6000,40,1)]:
        ground = np.load(src/(name+'-dem.npy'))*(1200/3937) - SURVEYS['br'][-1]
        photo = cv2.imread(str(src/(name+'-nc.jpg')),cv2.IMREAD_GRAYSCALE)
        assert ground.shape==photo.shape==(300,300)
        # Recolour the winter canopy for the game's seasonal tint. The woods
        # shader uses the same lightness to distribute individual trees.
        y = cv2.resize(photo,(150,150),interpolation=cv2.INTER_AREA).astype('f4')
        rgb = np.clip(y[...,None]*[.64,.86,.56]+[10,13,14],0,215)
        delta = np.diff(np.rint(rgb/4).astype('i2'),axis=1,prepend=0)
        levels.append(dict(e0=440450-half,n0=3998050+half,res=res,w=300,h=300,
                           q=step,H=second_diff(np.rint(ground/step)),cw=150,
                           rgb=b64(delta.astype('u1').transpose(2,0,1))))
    data = json.dumps(dict(levels=levels),separators=(',',':'))
    (ROOT/'js/data/course-blowingrock-far.js').write_text(
        "(globalThis.COURSE_DATA ??= {})['blowingrock-far'] = " + data + ";\n",
        encoding='utf8',newline='\n')

def build(src,k,numbers):
    if k=='br' and (not numbers or 'far' in numbers):
        mountain_views(src)
        if numbers==['far']:
            return
        numbers = [n for n in numbers if n!='far']
    course,e,north,w,h,datum = SURVEYS[k]
    tees,card = read_card(course)
    ways,tags = read_map(src/(k+'.osm'),e,north)
    lines,greens = routes(k,ways,tags,card)
    survey = box(0,0,w,h)
    land = mapped_land(k,ways,lines)
    shapes = {kind:[] for kind in ('green','tee','practice','fairway','bunker','road','building')}
    def add(kind,geo):
        for p in getattr(geo,'geoms',[geo]):
            if p.geom_type=='Polygon' and p.area>1:
                shapes[kind].append([('outer',np.array(p.exterior.coords))])
    for green in greens.values():
        add('green',green)
    water = [Polygon(a) for a in LAKES.get(k,[])]
    sand = [oval(*a) for a in SAND.get(k,[])]
    # Cart crossings measured between banks on the public orthophoto.
    spans = {
        'oh': [((776,699),(793,701)), ((850,847),(867,850)), ((877,958),(895,957)),
               ((653,1014),(671,1037))],
        'kh': [((1074,1224),(1055,1264)), ((1187,1275),(1175,1299)),
               ((1125,640),(1156,689))],
        'br': [((1105,631),(1105,645))],
    }
    mapped_tees,bridges = [],[(np.array(a),np.array(b)) for a,b in spans.get(k,[])]
    if k=='oh':
        # Paths and the two creek crossings marked on the club's card.
        for p in [
            [(314,1188),(347,1123),(394,1060),(487,967),(500,925),(546,910),(618,837),(800,812),(891,834),(925,809)],
            [(925,809),(931,745),(915,697),(878,698),(808,703),(752,701),(639,694),(602,696),(618,633),(658,558),(672,491),(688,412),(705,307),(698,235)],
            [(810,334),(806,451),(825,520),(811,581),(771,605),(717,595),(643,631)],
            [(601,696),(475,694),(405,701),(363,709),(313,749),(301,789),(344,810),(269,890),(356,913),(468,903),(549,829),(607,770),(595,751)],
            [(313,1247),(459,1254),(562,1243),(717,1274),(789,1271),(901,1257),(951,1231),(924,1180),(851,1134),(717,1127),(643,1151),(578,1142),(674,1095),(678,1060)],
            [(681,1052),(671,1037),(653,1014),(611,1006),(573,970),(623,956),(738,957),(800,967),(847,960),(897,957),(936,953),(934,859),(888,852),(847,846),(731,852),(700,844),(653,845),(590,904)],
            [(712,1007),(754,1054),(812,1077),(891,1120),(943,1180),(1033,1199),(1094,1179),(1137,1216),(1074,1288),(1014,1323),(920,1285),(875,1291),(820,1346),(779,1361),(618,1327),(516,1314),(436,1281),(325,1271)],
        ]:
            shapes['road'].append((np.array(p),2.2))
    for i,v in tags.items():
        p = ways[i]
        if len(p)<2 or not survey.intersects(LineString(p)):
            continue
        golf = v.get('golf')
        if k=='br' and v.get('highway') in ('path','footway'):
            shapes['road'].append((p,2.1))
        if golf in ('cartpath','path') or v.get('highway') in ('residential','service','tertiary','secondary'):
            shapes['road'].append((p,2.4 if golf else 5.5))
            if v.get('bridge')=='yes' and golf:
                bridges.append((p[0],p[-1]))
        if len(p)<4:
            continue
        poly = Polygon(p).buffer(0)
        if v.get('building'):
            add('building',poly.intersection(survey))
        if golf in ('water_hazard','lateral_water_hazard') or v.get('natural')=='water':
            # The former pond across White 6 is grass in both surveys.
            if k=='kh' and i==39082210:
                continue
            if poly.area>70 and poly.distance(land)<80:
                water.append(poly.intersection(survey))
        elif golf=='bunker' and poly.distance(land)<10:
            sand.append(poly)
        elif golf=='fairway' and poly.distance(land)<10:
            add('fairway',poly)
        elif golf=='tee' and poly.geom_type=='Polygon':
            mapped_tees.append(poly)
    for row in CUTS.get(k,[]):
        discs = [Point(x,y).buffer(r) for x,y,r in row]
        swath = unary_union([a.union(b).convex_hull for a,b in zip(discs,discs[1:])])
        add('fairway',swath.buffer(8).buffer(-8).simplify(.4))
    dem = np.load(src/(k+'-dem.npy')) * (1200/3937)
    if k=='br':
        # The valleys on the far side of the property exceed the encoder's
        # height range. Ease only the background, keeping the hole relief.
        dem = np.clip(dem,1056,1178)
    nc = cv2.imread(str(src/(k+'-nc.jpg')))
    naip = cv2.cvtColor(cv2.imread(str(src/(k+'-naip.jpg'))),cv2.COLOR_BGR2RGB)
    rgb = cv2.resize(naip,(w,h),interpolation=cv2.INTER_AREA)
    assert dem.shape == (2*h,2*w) and nc.shape[:2] == (h,w) and naip.shape[:2] == dem.shape
    green_mask = unary_union(list(greens.values())).buffer(2.3)
    sand_mask = unary_union(sand).difference(green_mask)
    add('bunker',sand_mask)
    # Keep the water-bed interpolation off the last green samples.
    lakes = unary_union(water).difference(green_mask.buffer(2.2))
    # Short reaches of the creeks. Each reach follows its own bed height.
    creeks = {
        'oh': [[(769,681),(780,702),(789,722),(793,743),(796,764)],
               [(844,830),(858,849),(871,878),(880,907),(882,931),(889,964)]],
        'br': [[(998,648),(1025,643),(1051,641),(1075,642),(1104,638),
                (1121,634),(1157,636),(1180,637),(1207,640),(1233,639),(1266,628)]],
    }
    reaches = [LineString([a,b]).buffer(1.4,cap_style=2).difference(green_mask.buffer(2.2))
               for path in creeks.get(k,[]) for a,b in zip(path,path[1:])]
    avoid = unary_union([lakes,sand_mask,green_mask])
    markers,pads = markers_for(k,lines,tees,card,mapped_tees,avoid,dem,nc)
    all_pads = unary_union([p for row in pads.values() for p in row])
    add('tee',all_pads)
    for pad in mapped_tees:
        if pad.distance(all_pads)<2 and pad.distance(avoid)>2:
            add('tee',pad)
    # Out of bounds follows the parcel, with clearance for reconstructed
    # back tees that lie just outside an imprecise property outline.
    extensions = [LineString([tee,line[1]]).buffer(14)
                  for i,line in lines.items() for tee in markers[i].values()]
    own = unary_union([land,all_pads.buffer(7),green_mask.buffer(3),*extensions])
    boundary = np.zeros((h,w),'u1')
    for g in getattr(own,'geoms',[own]):
        cv2.fillPoly(boundary,[np.rint(g.exterior.coords).astype('i4')],1)
    wet = np.zeros_like(dem,bool)
    level = np.full_like(dem,np.nan)
    ponds = []
    for poly in [*getattr(lakes,'geoms',[lakes]), *reaches]:
        if poly.area < 12 or poly.geom_type!='Polygon':
            continue
        mask = np.zeros_like(dem,'u1')
        cv2.fillPoly(mask,[np.rint(np.array(poly.exterior.coords)*2-.5).astype('i4')],1)
        cells = mask>0
        y = float(np.median(dem[cells]))
        wet |= cells
        level[cells] = y
        ponds.append((poly.buffer(1.2).simplify(.35),y))
    crowns = canopy(nc,rgb)
    cut = raster(shapes['green']+shapes['tee']+shapes['fairway']+shapes['building'],w,h,np.asarray,1,1)
    crowns[cv2.dilate(cut,disk(3))>.1] = 0
    # Keep play corridors through long forced carries and narrow gaps.
    for i,line in lines.items():
        for p in markers[i].values():
            cv2.polylines(crowns,[np.rint(np.vstack([p,line[1:]])).astype('i4')],False,0,17)
    print(course,len(lines),'holes,',len(ponds),'ponds,',len(shapes['bunker']),'bunkers',flush=True)
    build_park(course,(e,north,w,h,datum),(90,90,w-180,h-180),
               ROOT,numbers or sorted(lines),card,tees,lines,pads,greens,shapes,
               dem,crowns,np.zeros_like(crowns),nc,naip,rgb.astype('f4'),wet,level,ponds,
               land,[],bridges,[],{},boundary=boundary,origin=tees[0],
               markers=markers,protect_fringe=True)

if __name__ == '__main__':
    build(Path(sys.argv[1]),sys.argv[2],sys.argv[3:])
