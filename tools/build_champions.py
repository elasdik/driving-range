"""Builds js/data/course-champions-1..18.js (the Champions Course at Bryan Park, Browns Summit NC) from public data. Same method and shared steps as the Players Course next door (build_bryan.py): parkland.py, course_lib.py.
Usage: python build_champions.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json (Overpass dump), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636), chm.npy and roof.npy (1 m: height above ground and roof returns of the
2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, winter), naip.png (.5 m, from the .3 m USDA NAIP of June 2025). All EPSG:26917 with the north-west corner E0, N1.
The Players Course is scenery here: its mapped greens, fairways, bunkers and tees are real turf too."""
import sys
from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import unary_union
import course_lib
from course_lib import *
from parkland import channels, build_park

SRC, OUT = sys.argv[1], sys.argv[2]; E0, N1, GW, GH, DATUM = 612300, 4005920, 2300, 2500, 210   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['blue', 'white', 'gold', 'red']
# par, stroke index, card yards: the club's own card (picture on bryanpark.com/champions-course), total 7255 6577 5904 5252. "All yardages measured to center of green."
CARD = [[4, 7, 410, 392, 358, 355], [4, 13, 463, 418, 386, 324], [5, 3, 519, 453, 424, 402], [3, 9, 206, 137, 112, 111], [4, 5, 442, 411, 390, 351], [5, 1, 536, 508, 447, 420], [3, 17, 175, 155, 120, 99], [4, 15, 410, 380, 352, 320], [4, 11, 436, 393, 354, 336],
        [4, 18, 390, 363, 305, 287], [5, 6, 543, 501, 477, 330], [3, 10, 205, 175, 155, 118], [4, 4, 472, 435, 326, 290], [3, 8, 233, 190, 178, 156], [5, 12, 492, 458, 413, 360], [4, 16, 416, 382, 352, 316], [4, 14, 435, 408, 376, 326], [4, 2, 472, 418, 379, 351]]
ell = lambda u, v, a, b, t=0: [(u + a * math.cos(q) * math.cos(t) - b * math.sin(q) * math.sin(t), v + a * math.cos(q) * math.sin(t) + b * math.sin(q) * math.cos(t)) for q in np.linspace(0, 2 * np.pi, 17)]
# tees the map lacks: raised level pads in the lidar ground at the distances on the card, most of them also mown rings in the photos
# the 14th's blue pad really ends about 222 yards from the green against 233 on the card: its outline is stretched 3 m back
PADS = {1: [ell(1228, 1596.5, 4.5, 4.5)], 2: [ell(1036.5, 1964, 9.5, 4.5, 1.05), ell(1024.5, 1941, 8, 4.3, .85), ell(1004.5, 1883.5, 5, 5), ell(1059.5, 2003, 4.5, 4.5)], 3: [ell(713.5, 1768.5, 4, 4), ell(694, 1713.5, 9.5, 4, 1.25), ell(684, 1687, 9.5, 4.5, 1.1)],
        5: [ell(490, 1290.5, 16, 5.5, .58), ell(531.5, 1307, 7.5, 3.5, .45)], 6: [ell(703, 1789, 9, 4.5, -.95), ell(690.5, 1811.5, 5, 5), ell(747.5, 1776, 8.5, 3.6, .92), ell(785.5, 1819.5, 5.5, 3.3, 1), ell(801.5, 1831.5, 5, 5)],
        8: [ell(1327.5, 2187, 4.5, 4.5), ell(1355, 2133.5, 4, 4), ell(1362, 2107, 4, 5)], 9: [ell(1509.5, 1822, 14, 4.2, 1.6)], 11: [ell(1910, 833.5, 7, 4), ell(1866, 833, 5, 4), ell(1843, 830.5, 7.5, 4.5, .2), ell(1817, 822.5, 4.5, 4), ell(1711.5, 811.5, 4.5, 3.2, .5)],
        13: [ell(1250, 684.5, 4, 4.5), ell(1208.5, 672, 7, 4.5, .6), ell(1227, 682, 4.5, 4), ell(1174, 655.5, 10, 4.5, .45), ell(1112, 645, 6, 3.6, .6), ell(1081, 632, 6.5, 4, .5)], 14: [ell(869.5, 722, 8.9, 4.2, .95), ell(842, 709, 14, 5, .33), ell(816.5, 706.5, 4, 2.8)],
        15: [ell(656, 729.5, 4.5, 3.5), ell(669, 727, 7, 4.5), ell(651.5, 791, 4.5, 7.5, .1), ell(654.5, 839, 5, 5)], 16: [ell(437, 1160, 12, 5.5, .22), ell(466, 1153, 6.5, 6.5), ell(492.5, 1178.5, 5.5, 5.5)], 17: [ell(836.5, 1318, 4.2, 13, -.08), ell(843, 1348, 5.5, 6.5), ell(831.5, 1393.5, 3.6, 5)],
        18: [ell(995, 1727, 6, 6), ell(1034.5, 1691, 5, 5), ell(1053, 1663.5, 5, 5), ell(1092.5, 1661, 5.5, 5.5)]}
# forward tees with no pad in the ground or the photos: level spots put at the card's distance (inferred)
PADS[7] = [ell(1013.5, 2241, 2.8, 2.8)]; PADS[9] += [ell(1503, 1778, 3.6, 3.6), ell(1503, 1761.5, 3.6, 3.6)]
GRASSED = [(1660, 1212), (1672, 1220), (1768, 1066)]      # no sand: two mapped bunkers behind the Players 18th that both photos show as grass, and a concrete pad by the 10th
# fairways the map lacks (all but the plain par threes): mown edges traced from the summer photo
FAIRWAYS = [[(1121, 1923), (1124, 1909), (1130, 1884), (1135, 1865), (1138, 1849), (1151, 1840), (1155, 1821), (1158, 1799), (1160, 1778), (1166, 1759), (1172, 1740), (1178, 1728), (1183, 1721), (1194, 1718), (1207, 1720), (1214, 1728), (1213, 1740), (1207, 1756), (1202, 1778), (1198, 1799), (1193, 1815), (1185, 1826), (1182, 1840), (1176, 1852), (1169, 1859), (1166, 1871), (1163, 1887), (1157, 1902), (1151, 1915), (1138, 1924)],
         [(788, 1729), (807, 1728), (819, 1734), (835, 1743), (851, 1750), (872, 1752), (894, 1754), (910, 1759), (929, 1767), (944, 1779), (960, 1792), (971, 1804), (974, 1817), (975, 1836), (972, 1847), (963, 1853), (951, 1851), (944, 1847), (940, 1836), (933, 1823), (926, 1808), (916, 1800), (904, 1795), (879, 1790), (860, 1786), (835, 1773), (813, 1761), (791, 1743)],
         [(636, 1607), (650, 1606), (655, 1592), (655, 1577), (650, 1555), (641, 1536), (625, 1521), (612, 1511), (600, 1499), (593, 1488), (584, 1464), (567, 1452), (553, 1442), (538, 1433), (522, 1419), (520, 1405), (503, 1405), (484, 1403), (488, 1414), (497, 1427), (506, 1438), (522, 1450), (534, 1464), (547, 1480), (562, 1496), (578, 1508), (591, 1521), (603, 1533), (612, 1549), (619, 1564), (623, 1586), (628, 1600)],
         [(602, 1358), (616, 1363), (635, 1372), (651, 1379), (665, 1388), (676, 1402), (688, 1413), (701, 1426), (712, 1440), (718, 1454), (721, 1476), (722, 1491), (718, 1507), (710, 1508), (702, 1504), (699, 1491), (691, 1476), (679, 1457), (666, 1441), (660, 1429), (649, 1422), (641, 1418), (633, 1405), (622, 1398), (610, 1385), (602, 1372)],
         [(862, 1893), (871, 1887), (882, 1884), (893, 1896), (909, 1909), (917, 1924), (934, 1943), (937, 1959), (945, 1978), (959, 1987), (974, 1993), (984, 2012), (990, 2024), (990, 2056), (999, 2065), (1009, 2074), (1015, 2081), (1018, 2096), (1010, 2090), (996, 2078), (982, 2062), (971, 2043), (952, 2018), (940, 1999), (921, 1978), (899, 1956), (881, 1940), (865, 1918), (860, 1906)],
         [(1389, 2067), (1392, 2057), (1396, 2052), (1402, 2043), (1415, 2035), (1424, 2024), (1432, 2012), (1434, 1996), (1442, 1987), (1452, 1981), (1463, 1982), (1467, 1990), (1463, 2002), (1459, 2012), (1452, 2021), (1443, 2028), (1435, 2035), (1429, 2046), (1424, 2059), (1420, 2071), (1412, 2079), (1402, 2081), (1393, 2076)],
         [(1510, 1935), (1515, 1928), (1526, 1917), (1537, 1907), (1549, 1899), (1551, 1907), (1545, 1917), (1537, 1928), (1529, 1937), (1520, 1942), (1512, 1941)],
         [(1500, 1728), (1494, 1714), (1492, 1695), (1491, 1670), (1488, 1651), (1482, 1632), (1481, 1614), (1477, 1601), (1468, 1589), (1462, 1573), (1455, 1558), (1449, 1542), (1444, 1523), (1441, 1504), (1447, 1495), (1457, 1497), (1466, 1503), (1477, 1511), (1483, 1523), (1489, 1539), (1497, 1554), (1505, 1570), (1514, 1582), (1518, 1595), (1519, 1611), (1522, 1632), (1524, 1654), (1524, 1686), (1524, 1711), (1522, 1728), (1514, 1733), (1507, 1733)],
         [(1648, 1086), (1651, 1073), (1660, 1066), (1674, 1059), (1681, 1047), (1693, 1039), (1709, 1033), (1728, 1023), (1743, 1017), (1754, 1018), (1760, 1027), (1759, 1036), (1751, 1041), (1737, 1045), (1721, 1050), (1706, 1058), (1690, 1070), (1678, 1080), (1665, 1088), (1654, 1090)],
         [(1690, 804), (1702, 799), (1706, 788), (1699, 776), (1693, 763), (1684, 748), (1678, 737), (1668, 722), (1656, 704), (1645, 696), (1637, 690), (1628, 666), (1618, 651), (1606, 632), (1596, 613), (1592, 601), (1584, 588), (1573, 580), (1560, 577), (1554, 585), (1557, 601), (1565, 613), (1579, 632), (1593, 648), (1609, 672), (1621, 691), (1637, 713), (1652, 741), (1667, 769), (1676, 788), (1682, 799)],
         [(1057, 617), (1063, 611), (1062, 602), (1051, 594), (1038, 588), (1030, 578), (1024, 566), (1022, 550), (1025, 534), (1028, 519), (1029, 500), (1033, 481), (1034, 462), (1032, 447), (1026, 433), (1018, 417), (1008, 417), (1006, 431), (1004, 450), (1002, 469), (1001, 491), (999, 512), (998, 538), (999, 562), (1001, 584), (1007, 597), (1019, 606), (1035, 611), (1048, 616)],
         [(720, 667), (725, 656), (736, 653), (751, 653), (757, 661), (757, 673), (753, 695), (747, 700), (736, 698), (722, 695), (719, 682)],
         [(608, 893), (617, 889), (626, 892), (628, 902), (620, 918), (611, 928), (601, 940), (601, 956), (589, 965), (576, 967), (574, 956), (579, 940), (589, 928), (590, 915), (598, 902)],
         [(445, 1052), (454, 1043), (473, 1045), (492, 1035), (511, 1029), (520, 1037), (504, 1049), (495, 1068), (482, 1081), (464, 1078), (458, 1065)],
         [(527, 1191), (531, 1180), (541, 1175), (553, 1178), (569, 1189), (588, 1200), (606, 1208), (631, 1212), (656, 1214), (681, 1212), (700, 1205), (719, 1195), (734, 1194), (747, 1191), (747, 1203), (738, 1211), (719, 1216), (697, 1222), (681, 1233), (666, 1238), (644, 1234), (619, 1238), (594, 1238), (572, 1231), (553, 1223), (538, 1216), (528, 1203)],
         [(846, 1449), (847, 1440), (855, 1435), (866, 1436), (875, 1442), (881, 1456), (883, 1478), (882, 1502), (883, 1521), (888, 1534), (891, 1552), (894, 1571), (902, 1590), (910, 1609), (916, 1624), (924, 1643), (927, 1654), (914, 1660), (905, 1649), (896, 1637), (888, 1618), (882, 1599), (875, 1581), (868, 1565), (862, 1548), (861, 1531), (858, 1512), (855, 1496), (850, 1478), (847, 1462)],
         [(1108, 1593), (1110, 1583), (1119, 1576), (1132, 1566), (1144, 1551), (1154, 1538), (1163, 1522), (1176, 1508), (1191, 1494), (1210, 1479), (1229, 1463), (1244, 1451), (1260, 1440), (1274, 1433), (1282, 1437), (1282, 1446), (1272, 1457), (1257, 1469), (1238, 1485), (1219, 1498), (1204, 1513), (1191, 1529), (1179, 1544), (1166, 1560), (1154, 1572), (1144, 1585), (1138, 1598), (1132, 1608), (1124, 1613), (1115, 1608)]]
# cart paths the map lacks: traced from the winter photo and moved onto the asphalt, which is grey in the straw
TRACK = [[(1297, 1362), (1280.7, 1369.6), (1279.1, 1370.8), (1274.9, 1375.1), (1257.6, 1394.7), (1245.5, 1422.2), (1241.8, 1429.2), (1237.7, 1433.3), (1234.4, 1435.7), (1225.6, 1440.9), (1219, 1445.6), (1206.2, 1457.4), (1197.9, 1466.4), (1180, 1479.2), (1169.2, 1488.1), (1162.4, 1492.3), (1135.4, 1505.3), (1129.9, 1511), (1118.2, 1524.6), (1112.2, 1532.8), (1100.8, 1554), (1090.8, 1584.1), (1079.1, 1594.8), (1073.8, 1603.7), (1064.7, 1621.5), (1057.7, 1638.1), (1055.8, 1641.6), (1051, 1648.1), (1045.1, 1653.7), (1037.9, 1663.1), (1025.9, 1676.4), (1018.4, 1685.9), (999.9, 1706.7), (994, 1707), (975.8, 1706.6), (973.5, 1706), (969.7, 1703.9), (961.7, 1697.9), (954.9, 1690.2), (953.3, 1674.2), (951.1, 1660.3)],
         [(1090.5, 1588.3), (1093.5, 1604), (1097.9, 1619.5), (1106.1, 1644.1), (1108.4, 1649.9), (1106.6, 1653.7), (1091.8, 1675.1), (1090.2, 1676.9), (1071.8, 1676.4), (1035.8, 1676.5)],
         [(1227, 1320.2), (1225.3, 1340.1), (1224.5, 1344.2), (1223.5, 1346.2), (1216.9, 1354.1), (1212.1, 1360.5), (1200.7, 1379.5), (1195.7, 1385.8), (1190, 1394.2), (1182.6, 1408.4), (1177.9, 1421.6), (1154.9, 1458.7)],
         [(1228, 755.1), (1226.3, 721), (1235, 691.9), (1237.9, 684.5), (1234.3, 660.7), (1233.6, 652.9), (1234.4, 652.1), (1257.4, 645.9), (1284.2, 640)],
         [(1232.7, 652.4), (1214.7, 640.4)],
         [(1235.9, 689), (1215.9, 688.1), (1202, 685.6), (1190, 685), (1148.8, 664.6), (1090, 645), (1084.2, 643.4), (1071, 638.6), (1049.7, 633), (1039.8, 631.7), (1035.9, 630.6), (1028.4, 627.8), (1021.2, 624.1), (990.9, 613.7)],
         [(645.8, 903.9), (663.9, 865.5), (664.4, 837.1), (662.8, 821.1), (662.6, 799), (663.4, 777), (665, 750.9), (665.7, 748.8), (684.1, 730.2), (687, 723), (691, 716.4), (701.4, 712.5), (710, 707.2), (715.5, 705), (731.5, 706.5), (741.4, 708.2), (810.9, 715.8), (832.7, 718.8), (840.6, 720.5), (846.6, 721.4), (869.8, 723)],
         [(1685, 1097), (1701, 1098), (1726.8, 1101.6), (1734.8, 1101.8), (1745, 1100.2), (1751.9, 1092.8), (1759.6, 1080.8), (1766.7, 1073.6), (1768.7, 1072.2), (1770.8, 1071.3), (1780.6, 1068.3), (1784.4, 1066.7), (1805.2, 1054.9), (1817.2, 1056.2), (1827, 1058.6), (1832.9, 1059.5), (1838.9, 1059.8), (1840.7, 1059.3), (1852.6, 1051.9), (1868.5, 1043.6), (1873.3, 1040.3), (1878.1, 1034.6), (1882.5, 1027.8), (1891.5, 1018), (1896.2, 1003.7)],
         [(1588.2, 1115.5), (1618.2, 1125.5)],
         [(1509.5, 585.9), (1525.3, 594.8), (1543.7, 602.7), (1547, 603.8), (1551.6, 614.4), (1562.5, 654.9), (1575.5, 674.9), (1590.1, 691.3), (1604.8, 712.8), (1619.4, 729.3), (1625.2, 742), (1629.8, 755), (1633.8, 761.8), (1637, 769.1), (1638.1, 770.7), (1642.7, 774.6), (1649.4, 778.8), (1662, 791.5), (1676.7, 808), (1678.6, 809.2), (1699.9, 814.6), (1709.7, 821.4)],
         [(1316, 633), (1329.2, 623.9), (1333.5, 619.9), (1335.8, 604.2), (1340.6, 602.9), (1346.6, 602.6), (1350.6, 603.2), (1360.1, 610.8), (1374.2, 618.9), (1400, 620.5)],
         [(660.6, 1374.2), (686.7, 1396), (690.9, 1400.4), (697, 1408.5), (700.9, 1413), (708.1, 1420), (717.9, 1427.3), (719.3, 1428.9), (723.2, 1436), (729, 1448.7), (734.8, 1463.8), (736.7, 1478), (740.8, 1499.3), (744.4, 1503.7), (750.1, 1509.4)],
         [(788, 1545.1), (786.7, 1561), (784.8, 1568.9), (784.1, 1570.5), (769.6, 1589.8), (768, 1629.9), (764.3, 1651.6), (761.5, 1664.9)],
         [(911, 1449.8), (916, 1469.1), (917.5, 1479.1), (915.5, 1529.2)],
         [(722.7, 1721), (727.7, 1731.9), (734.3, 1742.2), (754.2, 1767.4), (770.6, 1787.5), (781.4, 1796.5), (788.5, 1803.6), (810.3, 1821.3), (817.1, 1825.5), (833.2, 1833.7), (843.4, 1840), (856.6, 1849.2), (865.1, 1854.5), (870.3, 1857.4), (876.1, 1859.7), (883.1, 1864.2), (936.8, 1917.9), (940.2, 1923.1), (943.7, 1930.7), (953.3, 1948.2), (973.4, 1977.9), (979.5, 1985.7), (990.9, 2002.1), (999.2, 2018.3), (1004.2, 2026.9), (1020.8, 2049.4), (1040.8, 2074.4), (1054.7, 2096.5), (1061.5, 2106.4), (1063.5, 2110.3), (1065.7, 2138.5), (1067.4, 2148.7), (1067.1, 2152), (1062.5, 2157.4), (1059.5, 2160.1), (1053.3, 2165.1), (1042.8, 2172), (1041, 2177), (1038.5, 2186.7), (1036.9, 2190.4), (1035.9, 2191.6), (1044.8, 2199.2), (1055.4, 2204.9), (1100.6, 2226.3), (1106.2, 2228.5), (1118, 2232.1), (1126.7, 2236.9), (1134.6, 2243.6), (1135.9, 2245.4), (1140.5, 2259.8)],
         [(1425.4, 1424.1), (1456.1, 1439.7), (1459.2, 1445.3), (1466.7, 1463.8)],
         [(1442.6, 1967.7), (1439.3, 1972.8), (1429.4, 1983.2), (1425.8, 1988), (1420.9, 1996.7), (1414.1, 2013.5), (1406.3, 2022.2), (1394.9, 2033.6), (1388.4, 2041.6), (1377.9, 2058.6)],
         [(1337.1, 2124.7), (1321.1, 2171.7)],
         [(786.7, 1194.2), (795.1, 1180.3), (797.5, 1178.8), (803.1, 1182.6), (807.9, 1186.5), (817.7, 1199.3)],
         [(450.2, 1181), (473.7, 1185.9), (475.6, 1186.8), (480.3, 1190.7), (496.7, 1202.2), (505.8, 1210.2), (513.7, 1215.9), (516.5, 1220.7), (519.9, 1228), (528.5, 1242), (531.6, 1244.8), (540.1, 1250.4), (554.8, 1264.1)],
         [(474.5, 1184.9), (476.5, 1171.1), (479.9, 1157.4), (480.8, 1151.4), (480.7, 1149.2), (477.7, 1141.6), (473.6, 1134.6), (471.9, 1131)],
         [(722.7, 1723.4), (709.2, 1706), (699.3, 1686.2), (696.4, 1678.8), (690.2, 1657.7), (687.4, 1642), (684.2, 1626.5), (682.5, 1600.6), (681.1, 1592.7), (680, 1576.7), (678.7, 1564.8), (673.5, 1547.5), (672.8, 1545.7), (668.5, 1538.9), (658.5, 1526.3), (651, 1519.9), (649.5, 1514.5), (646.5, 1509.3), (643.1, 1500.3), (634.2, 1493.1), (629.3, 1489.9), (620, 1481.9), (614.8, 1478.9), (605.7, 1474.7), (587.4, 1462.3), (579.4, 1453.4), (568.5, 1438.9), (554.7, 1424.7), (543.5, 1408), (524, 1390.4), (505.3, 1378.6), (495.9, 1374.7), (476.3, 1364.6), (467, 1354.1), (460.9, 1346), (453.8, 1339), (445.7, 1333.2), (429.6, 1325.1), (419.1, 1312.7), (390.1, 1271.8), (384.8, 1261.1), (384.5, 1245.2), (369.2, 1224.1), (358.1, 1210), (356.6, 1209), (340.8, 1205.9), (333.5, 1202.3), (323.2, 1196.4), (321.7, 1196), (308, 1194.5), (298.3, 1196.4)],
         [(385.3, 1248.7), (393.1, 1246.9), (417, 1249.2), (421, 1249.7), (430.8, 1252.8), (435, 1253.6), (451.1, 1252.6), (464.7, 1250.2), (468.3, 1251.2), (475.1, 1255.3), (485, 1272.6), (489.5, 1276.5), (500.6, 1285), (505.8, 1287.6), (512.6, 1292), (519.8, 1295.5), (533.3, 1298.9), (535.1, 1299.7), (550.2, 1312.9), (556, 1314.6), (561.9, 1315.5), (573.7, 1313), (575.4, 1313.2), (588.7, 1328.2), (611.3, 1340.9), (621.1, 1344.3), (624.6, 1346.4), (639.1, 1357.1), (646.6, 1363.6), (661.3, 1374)],
         [(449.9, 1182.4), (428.5, 1177.1), (407.5, 1173.3)],
         [(470.2, 1130.2), (466.4, 1110.4), (468.1, 1098.1), (470.1, 1096.8), (473.6, 1099.4), (479.5, 1104.9), (484.3, 1108.6), (492.1, 1108.1), (503.7, 1106.3), (513, 1091.3), (514.9, 1079.9)],
         [(468.9, 1097.7), (459.3, 1088)],
         [(441.5, 1097.3), (457.2, 1088.5), (472.4, 1093.5), (482.8, 1087.2), (514.5, 1062.8), (523.8, 1055), (533.5, 1045.4), (550.4, 1036.8)],
         [(1002.6, 2255), (1016.2, 2249.8), (1018.9, 2246.1), (1022.1, 2238.5), (1020.8, 2230.5), (1018.8, 2204.5), (1019.2, 2202.5), (1022.3, 2194.9), (1023.8, 2193.6), (1035.7, 2191.8)],
         [(937.7, 2226.2), (936.6, 2234.1), (940.4, 2245.7), (942, 2247.8), (946.5, 2248.9), (952.8, 2249.7), (955.3, 2248.8), (958, 2245.3), (960.1, 2241.5), (955.4, 2232.4), (946, 2225), (938, 2226.1)],
         [(958.6, 2242.6), (971.8, 2255.4), (974.2, 2256), (1002, 2254.6)],
         [(1378.6, 2058.3), (1365.9, 2078.9), (1354.7, 2100.2), (1353.1, 2103.8), (1351.5, 2109.1), (1350.5, 2110.8), (1346.1, 2117.7), (1339.2, 2124.9)],
         [(933.2, 1617.6), (937.2, 1635.5), (948.8, 1651.9), (950.2, 1661.4)]]
NATIVE = [[(672, 757), (687, 739), (706, 721), (723, 728), (745, 734), (764, 742), (754, 744), (736, 744), (721, 751), (712.7, 772), (712.7, 795), (718, 815), (736, 841), (711, 849), (688, 853), (676, 834), (670, 803), (670, 776)], [(1170, 807), (1191, 817), (1184, 841), (1160, 846)], [(1935, 927), (1956, 938), (1930, 965), (1911, 955)],
          [(359, 1180), (403, 1181), (434, 1187), (472, 1191), (487, 1197), (506, 1209), (516, 1225), (525, 1244), (540, 1262), (512, 1275), (497, 1272), (484, 1256), (472, 1247), (444, 1250), (434, 1241), (394, 1239), (369, 1212)], [(636, 738), (644, 745), (645, 820), (632, 818), (606, 815), (604, 798), (622, 770)]]   # unmown grass
SHADED = [[(594, 1253), (598, 1249), (608, 1249), (612, 1255), (616, 1258), (625, 1256), (631, 1258), (630, 1266), (622, 1270), (612, 1266), (605, 1262.5), (597, 1261)], ell(1104, 2284.5, 6, 6)]   # two bunkers half under trees in the winter photo: right of the 16th fairway, beside the 7th green
PAVED = [[(1060, 1285), (1090, 1300), (1140, 1275), (1182, 1250), (1178, 1235), (1140, 1215), (1105, 1230)], [(1550, 1300), (1600, 1300), (1715, 1415), (1780, 1412), (1782, 1445), (1680, 1445), (1550, 1340)], [(1715, 510), (1740, 510), (1762, 588), (1784, 657), (1768, 660), (1746, 598), (1728, 541)]]   # maintenance yard, car park, the marina's gravel
BRIDGE = [((658.1, 867.7), (644, 904.1)), ((908.3, 662.8), (883.6, 690.9)), ((1317.2, 632.9), (1282.7, 638.9)), ((576.6, 1021.4), (547.8, 1035.4)), ((734.2, 939.5), (743.9, 922.8)), ((414.6, 1348), (414.6, 1363.5)), ((1755, 803), (1764.5, 803)), ((1025.5, 2247), (1034, 2244.2))]   # cart and foot bridges, end to end
LAKE, POOL = 211.91, 217.9                # the 2024 ground model holds Lake Townsend at 211.91 m, 6 m below its own banks; the 2015 water returns (median 217.86) and both photos put it at the full-pool shoreline
BROWN = [(960, 2088), (970, 2084), (990, 2083), (1000, 2088), (1010, 2097), (1016, 2112), (1017, 2122), (1008, 2127), (995, 2126), (980, 2122), (968, 2128), (959, 2115), (958, 2100)]   # the pond at the 6th green, which the map lacks
CREEKS = {38740798: 0, 38711246: 0, 38759570: 170, 38791489: 0, 38791955: 0, 1197554054: 0, 38741190: 0, 38734949: 0}   # the mapped streams that have a real channel in the lidar: way id -> metres to use (0 = all)
WINDOW = {3: (145, 110, 70), 4: (190, 220, 80), 11: (140, 160, 70), 12: (170, 220, 70), 13: (170, 220, 70), 14: (190, 230, 70), 15: (175, 130, 90)}   # wider where the lake lies beside or behind, so that the woods the game draws round the window stand well back: side, past the green, behind the tee

# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=2):
    """Chaikin corner cutting: the map's outlines have few points"""
    p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 5, 'path': 1.8, 'footway': 1.8, 'track': 3, 'secondary': 14, 'primary': 14, 'tertiary': 11}
same = lambda p: np.asarray(p); at = lambda a, u, v, o=1: nd.map_coordinates(a, [np.asarray(v) - .5, np.asarray(u) - .5], order=o, mode='nearest')
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; lines = {}; tees = []; greens_osm = []; streams = {}; ponds_osm = []; LAND = None
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    t = e.get('tags', {}); g = t.get('golf', '')
    if e['type'] == 'relation' and g == 'fairway': shapes['fairway'].append([(m['role'], round_off(uv(m['geometry']))) for m in e['members'] if m.get('geometry')]); continue
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    if e['id'] in CREEKS: streams[e['id']] = p
    if p[:, 0].max() < -50 or p[:, 0].min() > GW + 50 or p[:, 1].max() < -50 or p[:, 1].min() > GH + 50: continue
    if g == 'hole': lines[t['name'][0], int(t['ref'])] = p
    elif g == 'cartpath': shapes['road'].append((p, 2.5))
    elif t.get('highway') in WIDTH and 'bridge' not in t: shapes['road'].append((p, WIDTH[t['highway']]))
    elif t.get('leisure') == 'golf_course': LAND = Polygon(p)
    elif len(p) < 4: continue
    elif t.get('building'): shapes['building'].append([('outer', p)]) if Polygon(p).area > 20 else None
    elif g == 'bunker': shapes['bunker'].append([('outer', round_off(p, 1))]) if min(np.hypot(*(p.mean(0) - q)) for q in GRASSED) > 9 else print('grassed-over bunker left out', p.mean(0).round())
    elif g == 'fairway': shapes['fairway'].append([('outer', round_off(p))])
    elif g == 'green': greens_osm.append(p)
    elif g == 'tee': tees.append(p)
    elif t.get('natural') == 'water' and g == 'water_hazard' or e['id'] == 38830399: ponds_osm.append(p)
shapes['road'] += [(np.array(p, float), 2.5) for p in TRACK]; ponds_osm.append(np.array(BROWN, float)); holes = {n: lines['C', n] for n in range(1, 19)}
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')

def putting_surface(p):
    """outline of the bentgrass itself, dark green in the straw-coloured turf of the winter photo; it fits the green sizes drawn on the card within a metre, a little better than the map does"""
    c = p.mean(0); u0, v0 = (c - 30).astype(int)
    if u0 < 0: return p
    f = nd.gaussian_filter(nc[v0 * 5:(v0 + 60) * 5, u0 * 5:(u0 + 60) * 5].astype('f4'), (1.5, 1.5, 0)); m = (f[..., 1] > f[..., 2] * .965) & (f[..., 1] < 152) & (f[..., 1] > 72); a = np.zeros(m.shape, np.uint8); cv2.fillPoly(a, [((p - [u0, v0]) * 5).round().astype(int)], 1)
    m = morph(m & (cv2.dilate(a, disk(17)) > 0), cv2.MORPH_OPEN, 10); l, n = nd.label(m)
    if not n: return p
    m = nd.binary_fill_holes(l == np.bincount(l[l > 0]).argmax()); b = nd.gaussian_filter(m.astype('f4'), 6) > .5; k = max(cv2.findContours(b.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[::6, 0]; return (k + .5) / 5 + [u0, v0]
greens = {}
for p in greens_osm:
    c = p.mean(0); k = min(lines, key=lambda k: np.hypot(*(lines[k][-1] - c)))
    if np.hypot(*(lines[k][-1] - c)) > 15 or k in greens: shapes['practice'].append([('outer', p)]); continue
    o = Polygon(p).buffer(0); q = Polygon(putting_surface(p)).buffer(0); same_ = q.intersection(o).area / q.union(o).area
    greens[k] = q; print('green', *k, 'photo %.0f m2 map %.0f overlap %.2f' % (q.area, o.area, same_), end='; ')
greens['C', 10] = greens['C', 10].difference(LineString([(1833, 982), (1839, 990), (1840, 997), (1838, 1002), (1832, 1005), (1820, 1007)]).buffer(5))   # its collar runs up to the pond wall, the putting surface does not
print('\nmissing greens', [k for k in lines if k not in greens], 'practice', [tuple(r[0][1].mean(0).round().astype(int).tolist()) for r in shapes['practice']])
shapes['practice'].append([('outer', np.array(ell(1124, 1011, 9, 4.5)))]); shapes['green'] = [[('outer', np.array(g.exterior.coords))] for g in greens.values()]
# every tee belongs to the hole whose first leg it stands on
pads = {n: [Polygon(p) for p in PADS.get(n, [])] for n in range(1, 19)}
for p in tees:
    c = np.array(Polygon(p).centroid.coords[0]); leg = {k: L[0] + (L[1] - L[0]) / np.hypot(*(L[1] - L[0])) * np.arange(0, 150, 5)[:, None] for k, L in lines.items()}; k = min(lines, key=lambda k: (np.hypot(*(leg[k] - c).T) + .15 * np.arange(0, 150, 5)).min())
    if k[0] == 'C': pads[k[1]].append(Polygon(p))
shapes['tee'] = [[('outer', p)] for p in tees] + [[('outer', np.array(p, float))] for v in PADS.values() for p in v]
shapes['fairway'] += [[('outer', round_off(np.array(p, float)))] for p in FAIRWAYS]
chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
def sand():
    """most Champions bunkers are not on the map, but their white sand is the brightest ground in the winter photo"""
    im = cv2.resize(nc, (GW * 2, GH * 2), interpolation=cv2.INTER_AREA); m = morph((im.min(2) > 168) & (cv2.resize(chm, (GW * 2, GH * 2)) < 2.5), cv2.MORPH_OPEN, 1); known = raster(shapes['bunker'], GW * 2, GH * 2, same, .5, 1) > 0; near = unary_union([LineString(L).buffer(45) for k, L in lines.items() if k[0] == 'C']); l, n = nd.label(m); out = []
    for i, sl in enumerate(nd.find_objects(l), 1):
        b = l[sl] == i; a = b.sum() / 4
        if not 14 < a < 700 or (known[sl] & b).any(): continue
        k = max(cv2.findContours(np.pad(nd.binary_fill_holes(b), 3).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0]; p = (k - 3 + [sl[1].start + .5, sl[0].start + .5]) / 2; g = Polygon(p).buffer(0)
        if near.contains(g.centroid) and g.area > .5 * g.convex_hull.area and not g.buffer(-1.6).is_empty and min(LineString(t).distance(g.centroid) for t in TRACK) > 5 and min(np.hypot(g.centroid.x - a, g.centroid.y - b) for a, b in GRASSED) > 9: out.append([('outer', np.array(getattr(g.buffer(.3).simplify(.15).exterior, 'coords')))])
    return out
shapes['bunker'] += [[('outer', np.array(p, float))] for p in SHADED]; s = sand(); shapes['bunker'] += s; print('bunkers on the map', len(shapes['bunker']) - len(s), 'Champions bunkers from the photo', len(s))
own = [greens['C', n] for n in range(1, 19)] + sum(pads.values(), []) + [Polygon(p) for p in FAIRWAYS]; LAND = unary_union([LAND] + [g.buffer(14) for g in own] + [LineString(L).buffer(30) for L in holes.values()]); LAND = LAND.buffer(30).buffer(-30); LAND = Polygon(max(getattr(LAND, 'geoms', [LAND]), key=lambda g: g.area).exterior)

# ---------- water ----------
dem = np.load(SRC + '/dem.npy'); wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []; vv, uu = np.mgrid[0:GH * 2, 0:GW * 2] / 2 + .25
flat = np.abs(dem - LAKE) < .03; l, _ = nd.label(flat); lake = np.isin(l, np.nonzero(np.bincount(l.ravel()) > 400)[0]) & flat; l, _ = nd.label(lake | (dem < POOL - .05)); lake = np.isin(l, np.unique(l[lake])); lake = morph(lake, cv2.MORPH_OPEN, 1)   # with the half-way cells along the step and the low heads of the coves
print('lake %.0f m2, bank 2 m out %.2f .. %.2f' % (lake.sum() / 4, *np.percentile(dem[(cv2.dilate(lake.astype(np.uint8), disk(5)) > 0) & ~(cv2.dilate(lake.astype(np.uint8), disk(3)) > 0)], [5, 50])))
dem[lake | (cv2.dilate(lake.astype(np.uint8), disk(8)).astype(bool) & (dem < POOL))] = POOL - .1; wet |= lake; level[lake] = POOL
for k in cv2.findContours(cv2.dilate(lake.astype(np.uint8), disk(4)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]: PONDS.append((Polygon((k[:, 0] + .5) / 2).simplify(.5).buffer(0), POOL))
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
channels(streams, CREEKS, D5, wet, level, dem, PONDS, POOL)
for p in ponds_osm:
    g = Polygon(p).buffer(0); a = raster([[('outer', p)]], GW * 2, GH * 2, same, .5, 2) > .5; v, n = np.unique(dem[a].round(2), return_counts=True); ya = float(v[n.argmax()]) if n.max() > .3 * a.sum() else float(np.percentile(dem[a], 30)) + .05
    if a.sum() > 5e4: # the big ponds are levelled in the ground model, a better outline than the map's
        l, _ = nd.label((np.abs(dem - ya) < .04) & (cv2.dilate(a.astype(np.uint8), disk(8)) > 0)); a = l == np.bincount(l[l > 0]).argmax(); a = morph(a, cv2.MORPH_CLOSE, 2); k = max(cv2.findContours(cv2.dilate(a.astype(np.uint8), disk(4)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len); g = Polygon((k[:, 0] + .5) / 2).simplify(.4).buffer(0)
    else: g = g.buffer(1.5).simplify(.3)
    PONDS.append((g, ya)); wet |= a; level[a] = ya; print('pond', p.mean(0).round(), '%.0f m2 level %.2f' % (a.sum() / 4, ya), 'inside spread %.2f' % np.ptp(np.percentile(dem[a], [2, 98])))

# a crown that is still dark in the summer photo stands: bare lone oaks over straw would else pass for felled trees in the winter one
lum = nc.astype('f4').mean(2); live = cv2.resize((cv2.GaussianBlur(naip, (0, 0), 2).mean(2) < 95).astype(np.uint8), lum.shape[::-1], interpolation=cv2.INTER_NEAREST) > 0; live &= lum > 115; nc[live] = (nc[live] * (115 / lum[live])[:, None]).astype(np.uint8)
build_park('champions', (E0, N1, GW, GH, DATUM), (270, 360, 1780, 1930), OUT, sys.argv[3:] or range(1, 19),
           CARD, COL, holes, pads, {('P', n): greens['C', n] for n in range(1, 19)}, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, LAND, PAVED, BRIDGE, NATIVE, WINDOW)
