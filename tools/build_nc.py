"""Build NC courses with python tools/build_nc.py <sources> <br|oh|ch|tw|kh|rc|tr> [hole ...].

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
    'rc': ('raleigh', 716350, 3962400, 1500, 1250, 60),
    'tr': ('reynolds', 552200, 3984750, 2700, 1650, 200),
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
    # Reynolds returns through the woods northwest of the clubhouse.
    'tr': {10:[(681,1241),(434,1261),(289,1298)],
           11:[(217,1302),(339,1113),(418,1040)],
           12:[(537,1017),(700,1080)],
           13:[(785,1215),(746,1050),(758,931),(737,784)],
           14:[(748,710),(946,716),(1073,724)],
           16:[(1107,236),(1168,445),(1122,584)],
           17:[(1118,693),(1114,833)],
           18:[(1080,854),(964,1032),(981,1200)]},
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
    'tr': {1:(1806,1066,14,10,20),8:(1631,1076,18,9,-27),9:(1543,1356,16,10,37),
           10:(289,1298,16,9,6),11:(418,1040,11,9,-28),12:(700,1080,14,10,27),
           13:(737,784,15,9,36),14:(1073,724,13,10,-73),16:(1122,584,15,10,-83),
           17:(1114,833,14,10,-73),18:(981,1200,15,8,-61)},
    'br': {10:(1011,672,15,11,4), 12:(1386,701,32,11,2), 13:(1133,656,13,11,4)},
    'kh': {10:(1456,1517,9,17,8), 11:(1405,1814,15,10,-5),
           12:(1054,1867,14,11,7), 13:(1071,2386,14,9,39),
           14:(1210,2541,11,14,-28), 15:(1388,2183,16,9,-24),
           16:(1346,1864,12,14,29), 17:(1443,1647,10,16,-15),
           18:(1355,1227,19,11,18)}
}
# Bunker and water outlines missing in the map. Radii along/across, angle.
SAND = {
    'tr': [(1783,1067,5,3,51),(1799,1085,4,4,9),(1635,1093,6,3,-21),
           (1520,1356,6,3,63),(1533,1370,5,3,44),(307,1288,9,3,17),(322,1086,8,3,-48),
           (678,1073,7,3,62),(708,966,6,4,32),(753,809,7,4,65),(1058,732,8,4,59),
           (1146,476,10,5,72),(1145,488,8,4,114),(1130,823,8,5,70),
           (1101,818,5,4,18),(968,1191,7,5,50),(994,1204,9,4,-61)],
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
    'tr': [[(1628,1362,13),(1694,1317,18),(1735,1191,16),(1765,1116,14),(1790,1081,9)],
           [(1533,1115,11),(1515,1170,13),(1479,1250,17),(1508,1314,14),(1530,1336,8)],
           [(574,1247,11),(474,1255,16),(422,1262,15),(318,1293,10)],
           [(287,1190,9),(333,1120,16),(369,1076,18),(405,1048,10)],
           [(702,1080,9),(683,1077,7)],
           [(749,1095,11),(747,1041,14),(728,982,12)],[(751,917,13),(746,861,20),(741,806,10)],
           [(844,712,11),(927,714,13),(1015,714,11),(1052,717,8)],
           [(1128,365,12),(1163,446,19),(1162,492,14),(1130,559,9)],
           [(991,986,12),(963,1041,13),(965,1116,16),(979,1184,9)]],
    'rc': [[(1078,494,12),(1008,460,17),(946,428,21),(902,412,15),(889,410,13)],
           [(852,392,11),(809,374,16),(763,356,10)],
           [(690,377,10),(617,424,17),(570,435,15),(512,433,11),(462,412,8)],
           [(342,386,9),(302,392,8)],
           [(359,469,14),(420,483,18),(489,504,16),(532,519,9)],
           [(691,448,15),(748,442,18),(805,462,15),(880,488,14)],
           [(794,521,10),(753,524,9)],
           [(588,559,16),(528,601,17),(453,646,17),(385,689,12)],
           [(481,679,15),(556,638,19),(643,610,18),(690,596,14),(769,577,14)],
           [(792,577,10),(819,572,11)],
           [(957,578,10),(994,568,15),(1047,560,12),(1095,569,8)],
           [(1045,627,16),(984,637,16),(917,643,16),(861,652,18),(806,659,11)],
           [(702,662,12),(631,692,17),(570,722,16),(505,742,15),(455,758,11)],
           [(504,791,15),(636,839,17),(752,887,18),(842,927,17),(898,951,9)],
           [(886,880,11),(829,842,17),(764,787,18),(696,755,13),(677,751,8)],
           [(804,704,10),(858,704,11)],
           [(928,739,14),(976,729,14),(1036,714,17),(1081,687,13),(1119,677,10)],
           [(1046,796,14),(1011,807,18),(954,802,19),(884,792,10)],
           [(928,859,9),(961,875,10)],
           [(1052,905,12),(1130,835,16),(1186,784,17),(1223,733,15),(1249,688,9)]],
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
            if k == 'tr' and not (1104673349 <= i <= 1104673357 or i == 1102707023):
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

def markers_for(k, lines, tees, card, tee_pads, avoid, dem, winter, *, aims=None):
    # Search an arc around the first landing area at the scorecard distance.
    # Prefer mapped pads, level grass and the original bearing, in that order.
    if aims is None:
        aims = AIMS.get(k,{})
    markers, pads = {}, {}
    for n, line in lines.items():
        target = line[1]
        dist = np.linalg.norm(np.diff(line[1:], axis=0), axis=1).sum()
        pads[n], markers[n] = [], {}
        near = [p for p in tee_pads if Point(line[0]).distance(p)<145]
        for tee,yd in zip(tees,card[n-1][2:]):
            reach = yd*YD - dist
            assert reach > 10, (k,n,tee,reach)
            guide = aims.get((n,tee),line[0])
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
    keys = {'rc':[189312039], 'tr':[1104673358,1104673359,1104673362,1104673361],
            'br':[342999479,342999478], 'ch':[844109202],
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
        'rc': [((892,589),(930,573)), ((678,366),(707,343))],
        'oh': [((776,699),(793,701)), ((850,847),(867,850)), ((877,958),(895,957)),
               ((653,1014),(671,1037))],
        'kh': [((1074,1224),(1055,1264)), ((1187,1275),(1175,1299)),
               ((1125,640),(1156,689))],
        'br': [((1105,631),(1105,645))],
    }
    mapped_tees,bridges = [],[(np.array(a),np.array(b)) for a,b in spans.get(k,[])]
    if k=='tr':
        for p in [
            [(1511,1474),(1517,1408),(1574,1364),(1656,1305),(1694,1225),(1723,1129),(1756,1079),(1818,1040),(1838,967)],
            [(1850,936),(1863,926),(1936,932),(2011,959),(2128,980),(2207,912)],
            [(2160,847),(2095,858),(2006,861),(1957,886),(1951,905),(1965,928)],
            [(2253,814),(2291,973),(2318,1043),(2396,1154),(2438,1153),(2300,1177),(2199,1196),(2118,1216)],
            [(2080,1274),(2091,1148),(2024,1040),(1933,948),(1889,924),(1853,932),(1813,969)],
            [(1792,1021),(1714,1024),(1652,1040),(1560,1046),(1511,1128),(1462,1248),(1515,1361)],
            [(1010,1280),(858,1270),(759,1246),(680,1245),(623,1238),(465,1243),(329,1278),(243,1284),(233,1258),(344,1100),(408,1024),(531,1019)],
            [(530,1019),(606,1014),(741,1068),(776,1123),(798,1220)],
            [(791,1180),(765,1101),(756,1035),(737,985),(762,911),(757,808),(735,758),(811,724),(873,693),(1077,693),(1119,714)],
            [(1110,664),(980,504),(1016,409),(1060,265),(1084,247),(1105,253),(1124,353),(1166,384),(1184,483),(1147,580),(1099,655)],
            [(1114,731),(1098,799),(1064,870),(1018,906),(1007,951),(940,1036),(944,1114),(975,1140),(1013,1216)],
        ]:
            shapes['road'].append((np.array(p),2.2))
    if k=='rc':
        for p in [
            [(1146,592),(1129,611),(1094,618),(1069,611),(1060,586),(1032,595),(968,599),(929,573),(893,588),(844,609),(796,620),(756,636),(742,647),(730,679)],
            [(1151,534),(1088,499),(1033,469),(1005,447),(929,402),(804,345),(780,326),(750,309),(723,323),(707,343),(678,366),(659,399)],
            [(450,359),(434,368),(415,397),(383,414),(322,430),(274,421),(232,416)],
            [(384,730),(412,712),(432,707)],[(460,770),(480,792),(544,809)],
            [(644,550),(694,510),(744,490),(796,500),(829,511),(900,519)],
            [(705,719),(757,731),(815,727),(852,742),(891,743),(930,755),(1014,758),(1067,747),(1083,730)],
            [(1121,709),(1154,703),(1171,688),(1177,682),(1158,673)],
            [(893,886),(903,902),(920,925),(957,948),(976,975)],
            [(948,828),(980,842),(1014,874),(1009,908),(1051,887),(1107,863),(1184,839)],
        ]:
            shapes['road'].append((np.array(p),2.2))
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
        'rc': [[(869,427),(874,451),(883,482),(880,501),(877,524)],
               [(607,355),(624,352)], [(887,563),(903,591)]],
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
    if k=='tr':
        extensions.extend(LineString(line).buffer(10) for line in lines.values())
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
