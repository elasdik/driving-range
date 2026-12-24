"""Build the eighteen Astor Creek holes. Run with the directory containing ac.osm.

Course measurements in metres east and south of (552450, 3021000), EPSG:26917.
Greens, turning points, sand and shorelines traced from the St. Lucie County
Property Appraiser 2025 aerial (ArcGIS cf2e928fa13f4990877d84e10aa1b858).
The scorecard in js/course.js sets the five playing lengths. The public lidar
predates construction, so the shaping, contours and plantings are estimates
based on the architect's hole guide. No imagery is needed to run this build.
"""
from pathlib import Path
import sys

import cv2
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from build_nc import ROOT, read_card, read_map, oval, markers_for
from parkland import build_park

SURVEY = (552450, 3021000, 2200, 2750, 0)
# Tee bearing, turns, putting surface (centre, two radii, angle) and fairway
# sections (centre and half width). The first bend must lie past the short tees.
HOLES = [
    ([(950,1247),(759,1152)], (626,1030,17,11,73),
     [(831,1185,13),(773,1154,20),(727,1124,21),(662,1081,17),(640,1048,9)]),
    ([(468,1149)], (336,1177,22,13,53), [(385,1177,10),(360,1183,12)]),
    ([(351,1474),(572,1479)], (759,1481,16,12,-24),
     [(454,1485,15),(525,1473,19),(598,1464,21),(665,1485,17),(737,1487,12)]),
    ([(879,1723),(604,1745),(518,1714)], (384,1722,18,11,39),
     [(757,1765,14),(696,1754,18),(642,1749,15),(594,1718,18),
      (536,1713,20),(483,1729,17),(425,1733,14),(400,1730,9)]),
    ([(472,1946),(502,2141)], (509,2275,18,10,-67),
     [(482,2052,12),(483,2097,18),(503,2157,22),(511,2208,17)]),
    ([(496,2346)], (607,2459,17,11,14), [(571,2450,8),(588,2454,9)]),
    ([(690,2470),(912,2409)], (1058,2378,18,11,-14),
     [(770,2442,15),(844,2413,20),(920,2404,18),(994,2387,15),(1037,2383,10)]),
    ([(1144,2297),(1092,2032),(1086,1926)], (990,1810,19,11,20),
     [(1131,2199,13),(1090,2108,20),(1092,2050,18),(1080,1950,22),
      (1056,1880,20),(1006,1827,11)]),
    ([(1117,1679),(1203,1476)], (1289,1369,17,11,-44),
     [(1162,1587,12),(1185,1522,17),(1219,1471,18),(1269,1392,13)]),
    ([(1093,1091),(935,910)], (889,777,17,10,37),
     [(1013,1017,14),(951,957,19),(916,905,21),(881,872,18),(888,802,12)]),
    ([(847,680),(707,536)], (576,510,17,11,50),
     [(807,607,10),(769,565,20),(706,537,18),(654,538,17),(597,530,12)]),
    ([(621,428)], (781,332,19,12,7), [(702,400,9),(753,353,12)]),
    ([(831,206),(1013,378),(1097,452)], (1175,544,18,11,34),
     [(924,280,12),(963,348,18),(1007,391,23),(1078,435,19),(1127,462,15),(1164,518,10)]),
    ([(1377,543),(1556,744)], (1644,862,18,11,84),
     [(1464,664,14),(1527,716,20),(1573,747,18),(1617,826,12),(1633,845,9)]),
    ([(1674,923)], (1781,1027,18,11,93), [(1721,982,9),(1743,1000,10)]),
    ([(1838,1289),(1579,1228),(1451,1254)], (1312,1222,18,12,29),
     [(1741,1245,11),(1662,1226,18),(1604,1212,18),(1536,1237,19),
      (1476,1253,21),(1404,1252,16),(1335,1227,12)]),
    ([(1364,986),(1291,766)], (1226,658,18,11,-43),
     [(1342,899,13),(1313,822,18),(1291,768,16),(1251,717,18),(1230,681,10)]),
    ([(1017,714),(1104,945)], (1129,1055,18,12,55),
     [(1008,849,11),(1052,894,18),(1098,941,21),(1118,984,17),(1126,1035,10)]),
]

# Lake and canal edges, including the hooked shoreline inside the sixth.
LAKES = [
    [(300,1071),(357,1054),(419,1070),(501,1076),(506,1106),(426,1155),(363,1131),(302,1126)],
    [(595,977),(640,910),(706,858),(847,811),(847,862),(806,904),(702,899),(649,934),(638,990),(599,989)],
    [(780,1243),(823,1221),(904,1272),(876,1332),(789,1272)],
    [(310,1378),(369,1359),(495,1355),(554,1321),(606,1285),(740,1380),(769,1411),
     (705,1443),(629,1412),(576,1415),(497,1451),(420,1469),(339,1446)],
    [(611,1639),(713,1647),(838,1627),(893,1687),(872,1720),(800,1745),(736,1730),(614,1689)],
    [(468,1914),(524,1893),(531,2076),(504,2075),(485,2049),(489,1972)],
    [(518,2369),(506,2337),(525,2293),(556,2294),(578,2349),(620,2394),
     (724,2420),(686,2454),(644,2433),(590,2420),(549,2397)],
    [(646,1916),(810,1924),(927,2212),(788,2243),(687,2294)],
    [(913,1831),(969,1819),(1039,1941),(1044,2018),(1034,2073),(1113,2204),(1129,2250),
     (1093,2317),(991,2361),(986,2324),(1048,2220),(1047,2187),(1006,2077),(947,1936)],
    [(1112,2421),(1132,2350),(1196,2280),(1218,2367),(1179,2407)],
    [(930,1451),(1014,1358),(1077,1397),(1011,1615)],
    [(1096,1695),(1157,1607),(1185,1542),(1294,1415),(1173,1763)],
    [(580,478),(649,447),(715,387),(758,365),(723,433),(723,481),(662,490),(610,526),(581,511)],
    [(650,616),(686,575),(765,597),(823,629),(820,678),(753,711)],
    [(803,258),(849,231),(934,309),(946,402),(1071,481),(1110,552),(1105,570),
     (980,584),(950,490),(846,414)],
    [(1001,30),(1100,30),(1212,182),(1360,407),(1414,496),(1604,636),(1694,660),
     (1706,809),(1789,918),(1915,986),(1990,1300),(1917,1250),(1897,1172),
     (1840,1030),(1763,975),(1690,969),(1680,842),(1643,804),(1606,718),
     (1473,614),(1426,525),(1347,511),(1252,376),(1110,276)],
    [(1356,851),(1366,817),(1394,826),(1527,998),(1414,1009)],
    [(1282,1125),(1456,1134),(1597,1100),(1657,1157),(1813,1217),(1869,1218),
     (1857,1265),(1811,1256),(1752,1234),(1715,1226),(1626,1184),(1588,1180),
     (1502,1213),(1395,1203),(1346,1180),(1277,1178)],
    [(995,739),(1057,713),(1123,832),(1180,934),(1196,1048),(1164,1054),
     (1131,1018),(1130,933),(1093,901),(1049,857),(994,819),(988,784)],
]

# Small sand traps, then the connected waste areas. The fingers wrap around
# greens and islands of turf, so use narrow joined sections rather than discs.
SAND = [
    (756,1196,6,3,82),(675,1145,8,4,61),(667,1054,10,4,100),
    (345,1154,4,3,51),(353,1166,4,2,28),(369,1194,9,4,105),
    (398,1706,10,5,48),(524,1692,6,4,113),(601,1739,8,4,40),(618,1750,5,3,38),
    (502,2256,9,4,-61),(492,2283,7,3,90),(521,2286,8,3,99),
    (601,2444,10,3,14),(624,2449,7,3,21),(895,2416,13,6,29),
    (1078,2104,11,6,36),(1102,2025,8,4,-27),(1042,1859,7,4,105),
    (1053,1841,6,4,110),(997,1832,8,4,21),
    (1186,1492,5,4,105),(1199,1487,5,3,93),(1234,1423,6,3,-34),
    (913,870,7,4,-29),(929,858,5,3,112),(938,878,6,4,10),(879,794,10,4,42),
    (593,551,9,4,93),(749,316,7,4,9),(990,400,5,3,128),
    (1556,713,13,5,-8),(1601,822,7,4,-34),(1653,839,9,4,7),
    (1586,1222,4,2,31),(1595,1218,4,2,40),(1435,1271,11,5,108),
    (1393,1228,8,4,52),(1348,1202,5,3,43),
    (1315,756,10,4,-67),(1270,770,7,4,-39),
    (1096,921,4,2,57),(1073,971,11,5,-5),(1134,1035,5,2,57),(1143,1042,5,2,31),
]
WASTE = [
    [(482,1460,3),(548,1455,5),(573,1432,5),(631,1430,3),(671,1458,6),(715,1450,2)],
    [(471,2231,4),(493,2227,3),(530,2229,4),(544,2205,5),(549,2187,8)],
    [(533,2228,4),(547,2256,6)],
    [(847,660,5),(820,612,4),(792,590,7),(748,568,5),(691,562,8),(657,582,6),(614,578,3)],
    [(1103,413,4),(1100,475,7),(1116,506,4),(1139,557,6),(1162,576,3)],
    [(1773,996,5),(1755,999,5),(1763,1029,4),(1761,1046,5),(1772,1049,3)],
    [(1793,1007,4),(1808,1016,5),(1802,1036,4)],
    [(1690,1287,4),(1639,1298,4),(1609,1289,6),(1588,1264,7),
     (1568,1265,5),(1544,1291,7),(1492,1298,5),(1440,1292,8),
     (1414,1302,7),(1370,1289,5),(1346,1265,5),(1297,1261,7),(1276,1234,5)],
    [(1083,968,3),(1072,971,6),(1062,973,5),(1057,965,3)],
    [(1284,1376,5),(1302,1347,6),(1324,1341,3),(1350,1350,5),(1330,1427,4)]
]
PATHS = [
    [(1110,1195),(979,1256),(860,1203),(770,1225),(655,1141),(594,1064),(549,1070)],
    [(482,1124),(491,1177),(349,1224),(309,1226),(303,1411),(326,1470),
     (447,1505),(484,1461),(566,1435),(646,1426),(729,1446),(769,1443),(799,1498)],
    [(812,1614),(917,1694),(852,1770),(788,1792),(641,1775),(549,1751),(412,1761),(354,1752)],
    [(433,1873),(469,1908),(470,1974),(460,2096),(478,2174),(478,2382),
     (563,2478),(612,2491),(677,2470),(730,2481),(821,2454),(1070,2423),(1101,2410)],
    [(1101,2410),(1169,2290),(1129,2168),(1133,2102),(1111,1910),(1046,1800),(974,1771),
     (1113,1683),(1151,1539),(1267,1354),(1207,1308)],
    [(1078,1113),(1010,1051),(970,1007),(877,927),(858,780),(889,737),(839,664),
     (754,565),(596,581),(529,519),(654,365),(775,292),(805,224),(846,201)],
    [(846,201),(939,258),(1013,331),(1110,422),(1101,478),(1141,561),(1173,586),(1353,524),
     (1415,613),(1532,776),(1581,832),(1642,901),(1657,966),(1759,1068),(1811,1054),(1889,1106)],
    [(1889,1106),(1863,1275),(1745,1254),(1689,1301),(1530,1298),(1439,1322),(1286,1263),(1262,1143)],
    [(1275,1089),(1361,988),(1302,852),(1186,703),(1189,617),(1053,704),
     (966,722),(957,804),(1029,970),(1117,1095),(1161,1080)],
]


def ribbon(row):
    discs = [Point(x,y).buffer(r) for x,y,r in row]
    shape = unary_union([a.union(b).convex_hull for a,b in zip(discs, discs[1:])])
    return shape.buffer(5).buffer(-5).simplify(.3)


def terrain(water):
    """Low coastal relief and berms. Blend up gently from the lake shelves."""
    _, _, w, h, _ = SURVEY
    y, x = np.ogrid[:h,:w]
    ground = 8.8 + .38*np.sin(x/75+y/84) + .31*np.cos(y/46-x/38) + .16*np.sin(y/18+x/16)
    # Fronting ridge at 2, Biarritz swale at 3, banked punchbowl at 12.
    for n, (_, (cx,cy,rx,ry,angle), _) in enumerate(HOLES,1):
        area = np.s_[cy-50:cy+51,cx-50:cx+51]
        v,u = np.ogrid[-50:51,-50:51]
        r2 = u*u+v*v
        rise = .65*np.exp(-r2/820)
        if n == 2:
            rise += 1.05*np.exp(-((u-35)**2/90+v*v/550)) - .026*v*np.exp(-r2/650)
        elif n == 3:
            rise -= .42*np.exp(-(u*u/24+v*v/200))
        elif n == 12:
            rise += 1.25*np.exp(-((np.sqrt(r2)-26)/8)**2)*np.clip((6-v)/12,0,1)
        elif n == 9:
            rise += 1.2*np.exp(-((u-8)**2/120+(v-37)**2/220))
        ground[area] += rise
    shore = np.zeros((h,w),np.uint8)
    wet = np.zeros((h*2,w*2),np.uint8)
    ponds = []
    for p in water:
        ring = np.array(p.exterior.coords)
        cv2.fillPoly(shore,[np.rint(ring).astype('i4')],1)
        cv2.fillPoly(wet,[np.rint(ring*2-.5).astype('i4')],1)
        ponds.append((p.buffer(1.2).simplify(.4),7.0))
    dist = cv2.distanceTransform(1-shore,cv2.DIST_L2,5)
    bank = np.clip(dist/17,0,1)
    ground = 7 + (ground-7)*bank*(2-bank)
    dem = cv2.resize(ground.astype('f4'),(2*w,2*h),interpolation=cv2.INTER_CUBIC)
    return dem, wet>0, np.where(wet,7.,np.nan).astype('f4'), ponds

def planting(lines, excluded):
    """Small groups along the playing corridors and taller trees on the perimeter."""
    rng = np.random.default_rng(34987)
    points = [(709,576,11,2.5,4),(721,578,13,2.7,4),(573,1531,14,5.5,0)]
    _, _, w, h, _ = SURVEY
    mask = np.zeros((h,w),np.uint8)
    for shape in getattr(excluded,'geoms',[excluded]):
        cv2.fillPoly(mask, [np.rint(shape.exterior.coords).astype('i4')], 1)
    for line in lines.values():
        for a,b in zip(line,line[1:]):
            length = np.linalg.norm(b-a)
            dx,dy = (b-a)/length
            for side in [-1,1]:
                for v in np.arange(0,length,24):
                    offset = side*rng.uniform(29,124)
                    center = a + (b-a)*v/length + offset*np.array([-dy,dx])
                    kind = rng.choice([0,1,4,5],p=[.15,.1,.6,.15])
                    for x,y in center + rng.normal(0,6,(rng.integers(2,6),2)):
                        if 0<=x<w and 0<=y<h and not mask[int(y),int(x)]:
                            height = rng.uniform(2.4,4) if kind==5 else rng.uniform(7,15)
                            points.append((x,y,height,height*{0:.38,1:.22,4:.21,5:.48}[kind],kind))
    return np.array(points)


def build(src,numbers):
    e,north,w,h,_ = SURVEY
    tees,card = read_card('astorcreek')
    lines,greens = {},{}
    shapes = {k:[] for k in ('green','tee','practice','fairway','bunker','road','building')}
    def add(kind,geo):
        for p in getattr(geo,'geoms',[geo]):
            if p.geom_type=='Polygon' and p.area>1:
                shapes[kind].append([('outer',np.array(p.exterior.coords))])
    cuts = []
    for n,(route,green,cut) in enumerate(HOLES,1):
        lines[n] = np.array([*route,green[:2]],float)
        greens['P',n] = oval(*green)
        add('green',greens['P',n])
        cuts.append(ribbon(cut))
        add('fairway',cuts[-1])
    green_mask = unary_union(list(greens.values()))
    lakes = unary_union([Polygon(row).buffer(0).buffer(9).buffer(-9).buffer(-7).buffer(7).simplify(.6)
                         for row in LAKES]).difference(green_mask.buffer(6))
    water = [p for p in lakes.geoms if p.area>35]
    sand = unary_union([oval(*p) for p in SAND]+[ribbon(row) for row in WASTE])
    sand = sand.difference(green_mask.buffer(2.4)).difference(lakes.buffer(2))
    add('bunker',sand)
    for path in PATHS:
        shapes['road'].append((np.array(path),2.2))
    roads,tags = read_map(src/'ac.osm',e,north)
    land = unary_union([LineString(line).buffer(53) for line in lines.values()]+[green_mask.buffer(28)])
    for i,tag in tags.items():
        if tag.get('highway') in ('residential','tertiary','secondary','service') and len(roads[i])>1:
            shapes['road'].append((roads[i],5.4))
    for corners in [[(1101,1168),(1145,1111),(1196,1151),(1158,1203)],
                    [(1237,1344),(1253,1321),(1290,1336),(1274,1356)]]:
        add('building',Polygon(corners).difference(green_mask.buffer(9)))

    dem,wet,level,ponds = terrain(water)
    base = np.full((h,w,3),132,np.uint8)
    avoid = unary_union([lakes,sand,green_mask])
    # Tee rows turn with the shore. Use the pad directions on each bank,
    # especially for the carry over the corner on the home hole.
    rows = {
        4: [(885,1724),(847,1754),(810,1760),(755,1763),(629,1735)],
        5: [(460,1949),(467,1983),(468,2019),(472,2058),(487,2096)],
        6: [(496,2346),(508,2364),(516,2376),(531,2391),(548,2413)],
        9: [(1098,1660),(1126,1624),(1151,1591),(1167,1556),(1184,1511)],
        11: [(840,648),(837,594),(809,578),(770,553),(737,543)],
        13: [(831,206),(850,211),(889,245),(934,283),(978,337)],
        15: [(1668,938),(1674,960),(1689,979),(1710,986),(1733,991)],
        18: [(976,741),(974,769),(981,810),(1012,855),(1053,886)],
    }
    aims = {(n,t):p for n,row in rows.items() for t,p in zip(tees,row)}
    markers,pads = markers_for('ac',lines,tees,card,[],avoid,dem,base,aims=aims)
    all_pads = unary_union([p for row in pads.values() for p in row])
    add('tee',all_pads)
    edges = [LineString([p,lines[n][1]]).buffer(18) for n in lines for p in markers[n].values()]
    own = unary_union([land,*edges,all_pads.buffer(9),sand.buffer(8)])
    boundary = np.zeros((h,w),'u1')
    for g in getattr(own,'geoms',[own]):
        cv2.fillPoly(boundary,[np.rint(g.exterior.coords).astype('i4')],1)
    trees = planting(lines,unary_union([avoid.buffer(3),all_pads.buffer(9),*edges,*cuts]))
    # Low-frequency turf variation independent of the construction-era imagery.
    y,x = np.ogrid[:h,:w]
    value = 1+.044*np.sin(x/9+y/13)+.035*np.cos(x/31-y/14)
    rgb = value.astype('f4')[:,:,None]*np.array([115,144,82],'f4')
    empty = np.zeros_like(boundary,'f4')
    print('Astor Creek:', len(lines), 'holes,',len(water),'ponds,',len(shapes['bunker']),'sand areas',flush=True)
    build_park('astorcreek',SURVEY,(90,90,w-180,h-180),ROOT,numbers or sorted(lines),
               card,tees,lines,pads,greens,shapes,dem,empty,empty,base,
               cv2.resize(rgb.astype('u1'),(2*w,2*h)),rgb,wet,level,ponds,land,
               [],[],[],{},boundary=boundary,origin=tees[0],markers=markers,
               protect_fringe=True,region_name='range',tree_points=trees)


if __name__ == '__main__':
    build(Path(sys.argv[1]),sys.argv[2:])
