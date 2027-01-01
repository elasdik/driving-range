/* Real golf holes: unpacks js/data/course-*.js (built by tools/build_course.py) into the same kind of site object as the range.
   Each hole has its own frame: back or blue tee at the origin, green straight down -z, y = metres above the sea. */
(root => {
const TYPES = ['rough', 'fairway', 'green', 'tee', 'sand', 'path', 'water', 'heavy', 'beach', 'rock', 'fringe', 'ob'];
// card rows: par, stroke index, then yards from each tee in the order of `tees`
// Each Keith Hills nine can start a round. Keep one card and one set of terrain files per nine.
const keithNines = [
  { name: 'Orange', card: [[4, 5, 408, 334, 323, 306], [5, 1, 558, 530, 444, 444], [3, 17, 167, 148, 132, 113], [4, 15, 300, 272, 259, 218], [4, 9, 382, 344, 336, 299], [5, 7, 512, 486, 445, 377], [3, 13, 201, 160, 155, 125], [4, 11, 393, 353, 318, 318], [4, 3, 420, 393, 351, 344]] },
  { name: 'Black', card: [[4, 8, 436, 386, 373, 337], [4, 10, 400, 358, 307, 234], [4, 14, 367, 334, 311, 311], [5, 4, 542, 506, 460, 456], [3, 12, 212, 189, 150, 145], [4, 2, 394, 373, 280, 280], [4, 16, 337, 317, 310, 227], [3, 18, 171, 135, 130, 98], [5, 6, 517, 478, 446, 434]] },
  { name: 'White', card: [[4, 3, 349, 313, 265, 265], [4, 1, 409, 356, 336, 306], [4, 6, 360, 325, 285, 259], [3, 9, 189, 141, 126, 83], [4, 4, 349, 313, 262, 257], [4, 5, 379, 359, 349, 339], [3, 8, 188, 161, 138, 122], [4, 7, 412, 362, 316, 316], [5, 2, 495, 466, 425, 421]] }
];
const ncCredit = 'Map © OpenStreetMap contributors (ODbL). Terrain and imagery from NC OneMap and USDA NAIP. Tees, contours, trees and some hazards are approximate.';
function keithRoute(first) {
  const second = (first + 1) % 3, a = keithNines[first], b = keithNines[second];
  const name = `Keith Hills, ${a.name} / ${b.name}`;
  // White has nine stroke indexes. Interleave those with the original
  // Orange (odd) or Black (even) indexes when using a mixed scorecard.
  function side(nine) {
    if (nine.name !== 'White') return nine.card;
    return nine.card.map(([par, rank, ...yards]) => [par, rank * 2 - (first === 1 ? 1 : 0), ...yards]);
  }
  return { id: 'keith' + a.name.toLowerCase(), name, place: 'Buies Creek, North Carolina',
    namesForSearch: 'Keith Hills Golf Club Lillington Campbell University',
    note: `Start on ${a.name} and turn to ${b.name} at the Cape Fear River. Pick the front nine to play ${a.name} alone.`,
    credit: 'Keith Hills Golf Club scorecard. ' + ncCredit,
    tees: ['black', 'white', 'gray', 'orange'], card: [...side(a), ...side(b)],
    names: [a, b].flatMap(nine => nine.card.map((_, i) => nine.name + ' ' + (i + 1))),
    offsets: [first * 9, second * 9] };
}
// A single scorecard row can apply to several tee choices.
const teeRow = (keys, values) => Object.fromEntries(keys.map(k => [k, values]));
const pinehurstCredit = 'Pinehurst Resort scorecards. ' + ncCredit;
const banffCredit = 'Fairmont Banff Springs scorecard. Map © OpenStreetMap contributors (ODbL). Natural Resources Canada, CanElevation MRDEM, Open Government Licence – Canada. Contains modified Copernicus Sentinel data (2025). Contours, tees and trees are approximate.';
const COURSES = [
  { id: 'pebble', name: 'Pebble Beach', place: 'Pebble Beach, California', note: 'Play along Carmel Bay to the par-five 18th.', far: true, credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS. Forward tee positions are approximate.', tees: ['blue', 'gold', 'white', 'green', 'red'],
    card: [[4, 6, 378, 349, 337, 328, 310], [5, 10, 509, 491, 458, 428, 358], [4, 12, 397, 381, 340, 291, 285], [4, 16, 333, 308, 295, 251, 197], [3, 14, 189, 145, 134, 125, 111], [5, 2, 498, 490, 465, 457, 420], [3, 18, 107, 98, 94, 90, 87], [4, 4, 416, 388, 364, 354, 349], [4, 8, 483, 463, 436, 362, 350],
      [4, 3, 444, 428, 408, 344, 338], [4, 9, 370, 349, 338, 303, 298], [3, 17, 202, 187, 176, 167, 126],
      [4, 7, 401, 390, 370, 302, 295], [5, 1, 559, 545, 490, 452, 446], [4, 13, 392, 368, 338, 330, 247],
      [4, 11, 400, 378, 368, 324, 312], [3, 15, 182, 176, 166, 148, 142], [5, 5, 541, 531, 506, 491, 454]] },
  { id: 'gillespie', name: 'Gillespie Golf Course', short: 'Gillespie', place: 'Greensboro, North Carolina', note: '18 holes on 9 greens: 10 to 18 replay 1 to 9 from other tees', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USGS.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 17, 339, 315, 259, 254], [4, 5, 386, 372, 274, 270], [5, 3, 517, 506, 431, 423], [3, 15, 176, 164, 154, 149], [4, 11, 395, 383, 291, 282], [4, 13, 368, 360, 262, 260], [4, 7, 372, 359, 304, 301], [3, 9, 209, 192, 139, 135], [5, 1, 560, 542, 393, 389],
      [4, 14, 309, 301, 261, 257], [4, 12, 407, 375, 289, 285], [4, 4, 401, 390, 360, 355], [4, 18, 338, 320, 236, 231], [4, 8, 370, 362, 331, 326], [4, 10, 349, 342, 310, 305], [4, 6, 318, 311, 282, 278], [3, 16, 144, 138, 132, 129], [5, 2, 487, 480, 392, 388]] },
  { id: 'bryan', name: 'Bryan Park, Players Course', short: 'Bryan Park Players', place: 'Browns Summit, North Carolina', note: '18 holes by Lake Townsend, George Cobb 1974, reworked by Rees Jones', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USGS.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 1, 451, 419, 387, 335], [5, 13, 488, 460, 418, 390], [3, 11, 206, 169, 138, 129], [5, 5, 533, 510, 466, 436], [3, 9, 201, 167, 134, 105], [4, 15, 386, 363, 340, 279], [4, 7, 389, 362, 331, 302], [4, 17, 381, 362, 347, 332], [4, 3, 439, 414, 369, 336],
      [4, 16, 415, 373, 335, 293], [3, 10, 188, 176, 155, 145], [5, 18, 540, 493, 455, 411], [4, 2, 424, 390, 357, 319], [5, 6, 550, 494, 461, 431], [4, 14, 410, 396, 362, 324], [4, 12, 392, 357, 323, 276], [3, 8, 185, 179, 162, 146], [4, 4, 440, 417, 388, 348]] },
  { id: 'champions', name: 'Bryan Park, Champions Course', short: 'Bryan Park Champions', place: 'Browns Summit, North Carolina', note: '18 holes by Rees Jones, 1990, seven of them on Lake Townsend', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 7, 410, 392, 358, 355], [4, 13, 463, 418, 386, 324], [5, 3, 519, 453, 424, 402], [3, 9, 206, 137, 112, 111], [4, 5, 442, 411, 390, 351], [5, 1, 536, 508, 447, 420], [3, 17, 175, 155, 120, 99], [4, 15, 410, 380, 352, 320], [4, 11, 436, 393, 354, 336],
      [4, 18, 390, 363, 305, 287], [5, 6, 543, 501, 477, 330], [3, 10, 205, 175, 155, 118], [4, 4, 472, 435, 326, 290], [3, 8, 233, 190, 178, 156], [5, 12, 492, 458, 413, 360], [4, 16, 416, 382, 352, 316], [4, 14, 435, 408, 376, 326], [4, 2, 472, 418, 379, 351]] },
  { id: 'national', name: 'Greensboro National Golf Club', short: 'Greensboro National', place: 'Summerfield, North Carolina', note: '18 holes by Don and Mark Charles, 1995, round two lakes and the marsh behind them', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 17, 373, 348, 328, 283], [4, 3, 402, 371, 308, 294], [5, 9, 582, 553, 524, 476], [3, 13, 171, 155, 138, 126], [4, 1, 420, 396, 368, 324], [5, 7, 497, 467, 436, 307], [4, 15, 381, 351, 317, 252], [3, 11, 168, 146, 121, 106], [4, 5, 428, 396, 365, 234],
      [4, 6, 384, 361, 330, 288], [3, 4, 197, 172, 137, 101], [4, 12, 420, 377, 311, 283], [4, 2, 433, 401, 366, 313], [4, 8, 380, 347, 312, 272], [5, 10, 548, 517, 488, 451], [3, 16, 185, 161, 140, 69], [4, 18, 379, 335, 258, 222], [5, 14, 554, 491, 467, 412]] },
  { id: 'oaks', name: 'Forest Oaks Country Club', short: 'Forest Oaks', place: 'Greensboro, North Carolina', note: '18 holes by Ellis Maples, 1962, reworked by Davis Love III, home of the PGA Tour in Greensboro from 1977 to 2007', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery and property line: NC OneMap, USDA NAIP.', tees: ['black', 'blue', 'white', 'yellow', 'red'],
    card: [[4, 5, 429, 397, 366, 318, 262], [4, 9, 436, 385, 346, 318, 306], [3, 13, 184, 172, 162, 144, 132], [5, 17, 523, 503, 451, 409, 373], [4, 1, 434, 406, 377, 347, 269], [5, 7, 554, 544, 514, 469, 404], [4, 11, 412, 412, 375, 342, 219], [3, 15, 219, 182, 154, 131, 109], [4, 3, 436, 436, 405, 373, 322],
      [4, 14, 369, 369, 356, 315, 289], [5, 8, 551, 551, 504, 453, 393], [4, 2, 444, 416, 386, 334, 280], [3, 10, 204, 187, 156, 145, 97], [4, 16, 356, 356, 340, 307, 270], [4, 4, 463, 434, 395, 356, 308], [4, 18, 376, 355, 322, 301, 269], [3, 6, 222, 211, 178, 160, 146], [5, 12, 586, 543, 521, 495, 409]] },
  { id: 'crooked', name: 'Crooked Tree Golf Course', short: 'Crooked Tree', place: 'Browns Summit, North Carolina', note: '18 holes grown out of the nine-hole Monticello club of 1955', credit: 'Course map © OpenStreetMap contributors. Elevation: NC Emergency Management / NC CGIA lidar via NOAA. Imagery and property line: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 18, 340, 298, 281, 254], [4, 2, 426, 404, 371, 316], [4, 4, 422, 377, 345, 327], [4, 14, 356, 316, 287, 279], [4, 12, 370, 316, 302, 288], [4, 6, 303, 287, 273, 259], [3, 8, 194, 174, 157, 145], [4, 16, 289, 243, 225, 176], [5, 10, 460, 408, 374, 353],
      [4, 3, 414, 348, 307, 264], [3, 13, 182, 160, 141, 127], [4, 17, 401, 357, 342, 333], [3, 15, 170, 146, 130, 125], [5, 11, 501, 477, 439, 333], [4, 7, 383, 357, 234, 215], [4, 5, 355, 343, 317, 281], [5, 9, 570, 521, 484, 429], [4, 1, 420, 376, 329, 312]] },
  { id: 'pine', name: 'Pine Knolls Golf Club', short: 'Pine Knolls', place: 'Kernersville, North Carolina', note: '18 holes by the Poindexter brothers, 1969; greens 6 and 16, rebuilt since 2025, are estimates', credit: 'Course map © OpenStreetMap contributors. Elevation: USGS 3DEP. Imagery: NC OneMap, USDA NAIP.', tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 10, 381, 334, 280, 273], [5, 4, 462, 448, 402, 332], [3, 16, 177, 149, 115, 96], [4, 14, 297, 282, 231, 225], [4, 12, 375, 353, 314, 246], [4, 6, 394, 376, 312, 305], [4, 8, 361, 344, 295, 286], [5, 18, 461, 439, 384, 333], [3, 2, 197, 184, 94, 85],
      [5, 7, 508, 467, 385, 379], [3, 15, 180, 178, 165, 103], [4, 9, 376, 349, 309, 217], [4, 3, 352, 338, 309, 235], [4, 11, 386, 357, 323, 269], [4, 1, 361, 349, 280, 242], [4, 13, 335, 322, 256, 241], [5, 5, 518, 505, 450, 379], [3, 17, 194, 141, 119, 107]] },
  { id: 'meadowlands', name: 'Meadowlands Golf Club', short: 'Meadowlands', place: 'Wallburg, North Carolina', note: '18 holes through the Piedmont, with an estimate of the rebuilt eighth green', credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS 3DEP, NC OneMap, NAIP.', tees: ['black', 'blue', 'white', 'yellow', 'red'],
    card: [[4, 3, 433, 412, 352, 307, 301], [5, 11, 486, 449, 433, 404, 392], [3, 17, 151, 140, 129, 118, 98], [4, 9, 363, 348, 333, 295, 265], [4, 13, 361, 344, 329, 234, 229], [3, 15, 188, 175, 168, 148, 118], [4, 1, 412, 397, 389, 356, 277], [5, 5, 524, 500, 467, 431, 405], [4, 7, 389, 373, 339, 283, 250], [4, 2, 465, 441, 423, 303, 281], [3, 10, 192, 176, 160, 135, 131], [4, 6, 382, 367, 326, 281, 274], [4, 14, 412, 396, 387, 325, 291], [5, 12, 498, 470, 458, 435, 374], [4, 16, 378, 353, 297, 267, 214], [5, 8, 513, 499, 469, 438, 396], [3, 18, 175, 162, 141, 122, 114], [4, 4, 456, 437, 408, 350, 344]] },
  { id: 'augusta', name: 'Augusta National Golf Club', short: 'Augusta National', place: 'Augusta, Georgia', namesForSearch: 'Masters Amen Corner', note: 'Augusta National features Amen Corner on holes 11–13.', credit: '2026 Masters and member yardages. Course map © OpenStreetMap contributors (ODbL), USGS 3DEP and USDA NAIP. Unofficial recreation with estimated tee edges, trees and green contours.', tees: ['blue', 'white'], teeNames: { blue: 'Masters', white: 'Members' },
    names: ['Tea Olive', 'Pink Dogwood', 'Flowering Peach', 'Flowering Crab Apple', 'Magnolia', 'Juniper', 'Pampas', 'Yellow Jasmine', 'Carolina Cherry',
      'Camellia', 'White Dogwood', 'Golden Bell', 'Azalea', 'Chinese Fir', 'Firethorn', 'Redbud', 'Nandina', 'Holly'],
    card: [[4, 9, 445, 365], [5, 1, 585, 515], [4, 13, 350, 340], [3, 15, 240, 170], [4, 5, 495, 400], [3, 17, 180, 165], [4, 11, 450, 330], [5, 3, 570, 480], [4, 7, 460, 395],
      [4, 6, 495, 450], [4, 8, 520, 400], [3, 16, 155, 145], [5, 4, 545, 455], [4, 12, 440, 380], [5, 2, 550, 475], [3, 18, 170, 145], [4, 14, 450, 370], [4, 10, 465, 385]] },
  { id: 'beachwood', name: 'Beachwood Golf Club', short: 'Beachwood', place: 'North Myrtle Beach, South Carolina', note: '18 holes through Carolina pines, with a double dogleg on 14 and a long par 3 to finish', credit: 'Beachwood Golf Club scorecard. Course map © OpenStreetMap contributors (ODbL). USGS 3DEP and USDA NAIP. Some tees and fairway edges are estimated.', tees: ['blue', 'white', 'gold', 'black', 'red'],
    card: [[5, 15, 527, 504, 475, 469, 443], [4, 11, 366, 344, 326, 275, 270], [4, 5, 396, 374, 352, 273, 267], [3, 9, 172, 147, 129, 111, 88], [4, 3, 391, 371, 333, 292, 247], [4, 1, 402, 387, 369, 295, 287], [4, 17, 343, 324, 304, 276, 264], [3, 7, 187, 169, 152, 130, 125], [5, 13, 546, 510, 494, 474, 404], [4, 18, 328, 305, 294, 245, 237], [4, 2, 404, 352, 335, 321, 297], [4, 16, 360, 341, 319, 304, 251], [4, 14, 397, 377, 357, 339, 272], [5, 4, 575, 549, 523, 465, 455], [3, 8, 199, 180, 159, 152, 147], [4, 12, 386, 361, 339, 317, 286], [5, 10, 488, 463, 438, 406, 395], [3, 6, 224, 193, 180, 107, 101]] },
  { id: 'blowingrock', far: true, name: 'Blowing Rock Country Club', place: 'Blowing Rock, North Carolina', namesForSearch: 'Blowing Rock CC Blue Ridge',
    note: 'Narrow mountain fairways, a pond carry on 9 and back-to-back downhill par 3s on 15 and 16', credit: 'Golfify scorecard. ' + ncCredit,
    tees: ['gold', 'blue', 'white', 'red'],
    card: [[5, 11, 485, 476, 462, 440], [3, 7, 181, 170, 140, 113], [5, 9, 492, 471, 450, 414], [4, 1, 393, 381, 340, 273], [4, 3, 364, 323, 280, 259], [3, 15, 197, 158, 134, 108], [4, 17, 402, 359, 302, 262], [4, 13, 363, 323, 300, 284], [4, 5, 352, 347, 318, 271],
      [3, 16, 161, 109, 127, 117], [5, 4, 488, 454, 445, 338], [4, 10, 380, 311, 297, 277], [4, 8, 349, 260, 310, 253], [5, 6, 447, 402, 350, 326], [3, 12, 220, 201, 183, 166], [3, 14, 196, 179, 175, 157], [4, 18, 311, 292, 272, 257], [5, 2, 540, 505, 438, 405]] },
  { id: 'countryhills', name: 'Country Hills Golf Course', place: 'Gibsonville, North Carolina', namesForSearch: 'Country Hills Golf Club Browns Summit Brown Summit Hicone',
    note: 'Rolling Bermuda fairways with water on both nines and a carry over the lake on 18', credit: 'Country Hills scorecard. ' + ncCredit,
    tees: ['blue', 'white', 'gold', 'red'],
    card: [[4, 4, 385, 365, 350, 334], [4, 8, 326, 310, 282, 258], [5, 10, 506, 472, 445, 379], [3, 6, 188, 175, 131, 101], [5, 2, 556, 537, 503, 387], [4, 18, 305, 297, 286, 272], [3, 12, 152, 145, 130, 108], [4, 14, 384, 351, 327, 300], [3, 16, 178, 170, 152, 133],
      [5, 5, 492, 478, 453, 430], [4, 1, 393, 359, 349, 334], [3, 3, 190, 136, 118, 105], [4, 9, 244, 237, 223, 217], [4, 17, 333, 315, 269, 252], [4, 13, 336, 318, 299, 282], [3, 7, 156, 137, 125, 112], [4, 15, 324, 297, 279, 262], [5, 11, 425, 412, 376, 259]] },
  { id: 'oldehomeplace', name: 'Olde Homeplace Golf Club', place: 'Wallburg, North Carolina', namesForSearch: 'Old Home Place Old Homeplace Olde Home Place Walburg Winston Salem',
    note: 'Three par 5s on the front, consecutive par 3s on the back and water guarding 17', credit: 'Olde Homeplace scorecard. ' + ncCredit,
    tees: ['black', 'white', 'gray', 'red'], teeNames: { black: 'Championship', white: 'Men’s', gray: 'Senior', red: 'Ladies’' },
    card: [[4, 10, 351, 324, 314, 241], [5, 8, 472, 462, 442, 388], [3, 18, 146, 137, 122, 107], [4, 12, 331, 307, 271, 189], [5, 6, 524, 486, 461, 400], [4, 2, 426, 402, 317, 317], [3, 16, 182, 169, 158, 103], [4, 14, 350, 317, 307, 260], [5, 4, 535, 475, 383, 383],
      [4, 13, 382, 348, 338, 264], [4, 7, 377, 367, 298, 298], [3, 17, 176, 166, 149, 116], [3, 15, 163, 155, 145, 84], [4, 11, 366, 356, 320, 221], [4, 3, 386, 359, 269, 267], [4, 9, 346, 334, 298, 209], [4, 1, 395, 342, 258, 207], [5, 5, 562, 535, 389, 376]] },
  { id: 'tanglewood', name: 'Tanglewood Park, Championship Course', short: 'Tanglewood Championship', place: 'Clemmons, North Carolina', namesForSearch: 'Tanglewood Champions Golf Course Forsyth',
    note: 'The Championship layout, with water on 3 and 5 and a 614-yard par 5 on 14 from gold', credit: 'Golfify scorecard. ' + ncCredit,
    tees: ['gold', 'blue', 'white', 'black', 'red'], teeNames: { red: 'Red (long)' },
    card: [[4, 13, 364, 344, 327, 325, 281], [4, 3, 490, 467, 393, 340, 337], [3, 15, 235, 210, 182, 181, 130], [4, 9, 418, 395, 330, 330, 291], [4, 7, 424, 383, 336, 278, 266], [4, 11, 374, 359, 330, 310, 291], [3, 17, 198, 183, 135, 130, 112], [5, 1, 580, 540, 500, 460, 400], [4, 5, 435, 418, 387, 290, 289],
      [4, 12, 377, 364, 347, 340, 330], [3, 18, 190, 178, 161, 145, 130], [4, 4, 481, 421, 389, 327, 327], [4, 10, 400, 382, 362, 352, 342], [5, 2, 614, 575, 556, 500, 500], [4, 14, 387, 372, 290, 275, 260], [3, 16, 243, 208, 190, 155, 142], [4, 6, 456, 420, 400, 292, 292], [4, 8, 435, 418, 399, 303, 303]] },
  { id: 'raleigh', name: 'Raleigh Country Club', place: 'Raleigh, North Carolina', namesForSearch: 'Raleigh CC RCC Donald Ross',
    note: 'Donald Ross’s final design. Carry the lake on the sixth and climb back to the clubhouse on 18.',
    credit: 'Raleigh Country Club scorecard. ' + ncCredit,
    tees: ['ross', 'burgundy', 'blue', 'white', 'black'],
    hcpByTee: {
      burgundy: [13, 1, 11, 15, 3, 9, 5, 7, 17, 10, 6, 12, 8, 14, 16, 4, 18, 2],
      blue: [15, 7, 5, 17, 1, 11, 3, 9, 13, 6, 10, 12, 8, 14, 16, 2, 18, 4],
      white: [9, 1, 11, 15, 3, 17, 5, 7, 13, 6, 8, 10, 14, 12, 18, 2, 16, 4],
      black: [1, 3, 13, 15, 9, 17, 5, 11, 7, 4, 14, 10, 6, 8, 16, 12, 18, 2]
    },
    card: [[5, 13, 507, 496, 487, 463, 441], [4, 1, 450, 407, 350, 305, 262], [3, 11, 239, 204, 189, 143, 137],
      [4, 15, 365, 353, 341, 263, 256], [4, 3, 426, 400, 384, 349, 344], [3, 9, 274, 234, 203, 124, 103],
      [4, 5, 467, 439, 393, 366, 338], [5, 7, 581, 562, 536, 515, 420], [4, 17, 337, 323, 306, 281, 274],
      [4, 10, 438, 413, 380, 359, 353], [4, 4, 482, 418, 402, 300, 277], [5, 12, 640, 569, 524, 464, 393],
      [4, 8, 431, 420, 393, 374, 303], [3, 14, 238, 224, 197, 190, 137], [4, 16, 404, 351, 336, 258, 253],
      [4, 6, 442, 430, 415, 394, 292], [3, 18, 175, 152, 142, 126, 113], [4, 2, 498, 453, 433, 411, 341]] },
  { id: 'reynolds', name: 'Tanglewood Park, Reynolds Course', short: 'Tanglewood Reynolds', place: 'Clemmons, North Carolina', namesForSearch: 'Tanglewood Reynolds Course Forsyth',
    note: 'Follow wooded ridges above the Yadkin River and carry the water on the way home on 18.',
    credit: 'Forsyth County park map and Golfify scorecard. ' + ncCredit,
    tees: ['gold', 'blue', 'white', 'red'],
    card: [[5, 1, 540, 493, 473, 455], [4, 5, 394, 372, 337, 250], [3, 17, 179, 160, 142, 127],
      [4, 9, 343, 330, 322, 235], [4, 7, 385, 368, 360, 280], [4, 13, 378, 356, 347, 339],
      [5, 3, 474, 446, 424, 324], [3, 15, 211, 177, 140, 114], [4, 11, 363, 338, 318, 230],
      [4, 4, 435, 407, 343, 337], [4, 12, 370, 352, 326, 250], [3, 16, 191, 157, 141, 123],
      [5, 10, 480, 438, 396, 378], [4, 14, 364, 345, 332, 260], [5, 6, 494, 467, 460, 308],
      [4, 8, 407, 374, 359, 260], [3, 18, 148, 117, 105, 101], [4, 2, 411, 389, 369, 240]] },
  { id: 'astorcreek', name: 'Astor Creek Golf & Country Club', short: 'Astor Creek', place: 'Port St. Lucie, Florida', namesForSearch: 'Port St Lucie Port Saint Lucie FL',
    note: 'Play between the lakes and long ribbons of white sand. Decide how much water to cut off the corner on 18.',
    credit: 'Astor Creek scorecard and course guide. Map © OpenStreetMap contributors (ODbL) and St. Lucie County Property Appraiser imagery. Estimated contours, trees and hazard edges.',
    tees: ['black', 'blue', 'gray', 'white', 'astor'], teeNames: { gray: 'Grey' },
    names: ['Out to Play', 'Surprise Redan', 'Astor Biarritz', 'Double S', 'Next Decision', 'The Reflection',
      'Sling Shot', 'Long Water', 'Keep Left', 'To the Back', 'Double Palm', 'Astoria Punchbowl',
      'Meander', 'Deception', 'Short Horseshoe', 'Astounding Beauty', 'Hogback', 'The Waldorf'],
    card: [[4, 3, 426, 395, 351, 307, 241], [3, 17, 148, 124, 109, 92, 70], [4, 1, 447, 403, 367, 321, 265],
      [5, 9, 552, 509, 473, 411, 275], [4, 15, 360, 322, 283, 241, 196], [3, 13, 171, 152, 135, 111, 83],
      [4, 5, 429, 378, 335, 276, 218], [5, 7, 566, 520, 467, 408, 318], [4, 11, 382, 337, 289, 246, 194],
      [4, 6, 414, 365, 324, 259, 185], [4, 16, 339, 303, 267, 219, 179], [3, 10, 205, 174, 157, 121, 84],
      [5, 12, 522, 503, 446, 384, 310], [4, 4, 434, 391, 340, 284, 237], [3, 18, 157, 137, 113, 91, 70],
      [5, 8, 573, 518, 467, 419, 340], [4, 14, 393, 347, 288, 245, 179], [4, 2, 385, 360, 318, 264, 209]] },
  { id: 'pinehurst1', name: 'Pinehurst No. 1', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['blue', 'white', 'green', 'red', 'yellow'],
    parByTee: teeRow(['red', 'yellow'], [4, 5, 4, 5, 3, 4, 3, 4, 3, 4, 4, 3, 5, 4, 4, 4, 4, 5]),
    hcpByTee: teeRow(['red', 'yellow'], [4, 18, 2, 8, 12, 6, 14, 16, 10, 3, 1, 17, 11, 5, 7, 9, 15, 13]),
    card: [[4, 3, 391, 365, 365, 319, 237], [4, 1, 401, 391, 358, 358, 358], [4, 7, 353, 345, 345, 331, 250],
      [5, 17, 466, 458, 422, 422, 340], [3, 11, 173, 143, 118, 118, 90], [4, 5, 375, 355, 355, 281, 215],
      [3, 15, 167, 161, 143, 143, 104], [4, 13, 366, 338, 338, 249, 249], [3, 9, 148, 126, 126, 109, 106],
      [4, 14, 367, 357, 327, 327, 242], [4, 2, 410, 394, 394, 385, 262], [3, 10, 222, 218, 157, 136, 136],
      [4, 6, 414, 369, 331, 369, 331], [4, 12, 337, 324, 324, 316, 227], [4, 8, 352, 345, 324, 324, 235],
      [4, 4, 390, 381, 303, 303, 227], [4, 16, 331, 318, 318, 288, 288], [5, 18, 426, 418, 418, 389, 300]] },
  { id: 'pinehurst2', name: 'Pinehurst No. 2', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    namesForSearch: 'U.S. Open US Open', note: 'The U.S. Open tees play holes 8 and 16 as par fours. The resort sets play both as par fives.',
    tees: ['usopen', 'blue', 'ross', 'white', 'tufts', 'green', 'red'], teeNames: { usopen: 'U.S. Open' },
    parByTee: teeRow(['blue', 'ross', 'white', 'tufts', 'green', 'red'], [4, 4, 4, 4, 5, 3, 4, 5, 3, 5, 4, 4, 4, 4, 3, 5, 3, 4]),
    hcpByTee: teeRow(['green', 'red'], [9, 5, 3, 1, 11, 17, 13, 15, 7, 10, 14, 12, 6, 8, 18, 4, 16, 2]),
    card: [[4, 11, 402, 393, 393, 376, 376, 366, 340], [4, 3, 507, 439, 411, 411, 411, 390, 342], [4, 9, 387, 350, 350, 330, 330, 309, 283],
      [4, 1, 529, 474, 434, 434, 326, 326, 316], [5, 15, 576, 508, 508, 462, 432, 432, 417], [3, 5, 242, 203, 178, 178, 170, 170, 116],
      [4, 7, 424, 393, 393, 385, 313, 313, 306], [4, 17, 502, 469, 469, 440, 440, 419, 400], [3, 13, 191, 174, 148, 148, 148, 140, 124],
      [5, 18, 617, 580, 580, 455, 455, 438, 421], [4, 8, 483, 455, 375, 375, 375, 358, 320], [4, 10, 484, 419, 360, 360, 360, 336, 293],
      [4, 6, 385, 375, 375, 358, 358, 327, 278], [4, 2, 473, 433, 419, 419, 347, 347, 337], [3, 12, 202, 183, 170, 170, 153, 153, 124],
      [4, 16, 528, 513, 513, 478, 437, 437, 411], [3, 14, 205, 185, 185, 162, 152, 152, 145], [4, 4, 451, 415, 366, 366, 366, 358, 329]] },
  { id: 'pinehurst3', name: 'Pinehurst No. 3', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['white', 'green', 'red', 'yellow'],
    hcpByTee: teeRow(['red', 'yellow'], [13, 15, 3, 11, 7, 9, 1, 17, 5, 2, 12, 14, 8, 18, 6, 10, 4, 16]),
    card: [[4, 11, 283, 263, 251, 193], [3, 15, 119, 109, 98, 60], [4, 1, 346, 316, 307, 267],
      [3, 7, 151, 124, 113, 82], [4, 13, 296, 285, 276, 187], [3, 9, 166, 149, 134, 97],
      [4, 5, 327, 304, 278, 252], [3, 17, 111, 99, 83, 76], [4, 3, 327, 311, 283, 244],
      [4, 2, 338, 321, 309, 238], [5, 16, 502, 458, 429, 389], [3, 6, 196, 177, 124, 119],
      [5, 18, 423, 411, 403, 329], [3, 12, 191, 177, 128, 109], [4, 14, 328, 316, 296, 256],
      [4, 10, 319, 297, 267, 241], [4, 8, 346, 336, 306, 251], [4, 4, 386, 370, 262, 252]] },
  { id: 'pinehurst4', name: 'Pinehurst No. 4', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['orange', 'blue', 'putterboy', 'white', 'lad', 'green', 'red'], teeNames: { putterboy: 'Putter Boy' },
    hcpByTee: teeRow(['green', 'red'], [13, 9, 15, 17, 1, 11, 3, 7, 5, 2, 18, 4, 8, 16, 14, 12, 10, 6]),
    card: [[4, 7, 450, 420, 404, 404, 382, 382, 319], [5, 13, 512, 498, 498, 473, 473, 443, 402], [4, 11, 431, 411, 378, 378, 378, 359, 276],
      [3, 17, 153, 140, 140, 119, 119, 100, 83], [4, 1, 489, 481, 460, 460, 355, 355, 341], [3, 9, 217, 200, 184, 184, 159, 159, 132],
      [4, 3, 439, 421, 421, 404, 380, 380, 356], [4, 15, 409, 402, 402, 374, 374, 350, 331], [5, 5, 527, 517, 517, 484, 464, 464, 436],
      [4, 4, 432, 420, 392, 392, 362, 362, 345], [3, 18, 174, 165, 165, 137, 137, 124, 102], [4, 10, 453, 440, 387, 387, 360, 360, 340],
      [5, 8, 529, 521, 521, 504, 504, 474, 455], [3, 12, 216, 207, 179, 179, 161, 161, 115], [4, 16, 398, 386, 331, 331, 331, 245, 228],
      [4, 14, 321, 298, 298, 274, 274, 260, 244], [5, 6, 590, 573, 573, 536, 510, 510, 426], [4, 2, 487, 461, 408, 408, 376, 376, 329]] },
  { id: 'pinehurst5', name: 'Pinehurst No. 5', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['gold', 'blue', 'white', 'green', 'red', 'yellow'],
    hcpByTee: teeRow(['red', 'yellow'], [3, 9, 15, 1, 17, 7, 13, 11, 5, 10, 4, 18, 8, 16, 2, 12, 6, 14]),
    card: [[4, 7, 410, 403, 375, 337, 310, 235], [5, 3, 485, 480, 450, 443, 414, 357], [4, 15, 393, 352, 327, 315, 289, 289],
      [4, 1, 425, 420, 392, 351, 323, 261], [3, 17, 166, 168, 160, 141, 128, 120], [4, 11, 409, 403, 391, 368, 319, 234],
      [4, 13, 377, 353, 327, 317, 288, 288], [4, 5, 430, 425, 389, 338, 290, 220], [4, 9, 380, 372, 363, 353, 315, 285],
      [4, 6, 371, 363, 334, 300, 292, 210], [4, 16, 385, 381, 324, 311, 287, 237], [3, 18, 185, 180, 158, 138, 110, 92],
      [5, 2, 523, 511, 479, 439, 415, 340], [3, 10, 188, 180, 161, 121, 106, 87], [4, 8, 436, 397, 370, 350, 322, 274],
      [5, 4, 505, 497, 471, 420, 407, 347], [4, 12, 388, 370, 360, 329, 303, 241], [4, 14, 367, 362, 343, 314, 305, 240]] },
  { id: 'pinehurst6', name: 'Pinehurst No. 6', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['gold', 'blue', 'white', 'fazio', 'green', 'cardinal', 'red', 'yellow'],
    hcpByTee: teeRow(['cardinal', 'red', 'yellow'], [3, 7, 15, 17, 1, 13, 11, 9, 5, 16, 12, 2, 14, 6, 10, 18, 4, 8]),
    card: [[4, 3, 441, 411, 381, 355, 355, 322, 322, 234], [5, 13, 537, 529, 515, 461, 461, 461, 422, 330], [3, 15, 198, 176, 163, 136, 136, 136, 112, 112],
      [4, 7, 402, 379, 342, 310, 310, 310, 239, 239], [4, 1, 415, 391, 366, 366, 339, 324, 324, 240], [5, 17, 515, 492, 467, 467, 452, 452, 397, 338],
      [3, 11, 213, 171, 159, 159, 151, 131, 131, 131], [4, 9, 385, 371, 344, 344, 324, 294, 294, 275], [4, 5, 441, 420, 401, 381, 381, 335, 335, 250],
      [5, 18, 500, 475, 442, 442, 403, 403, 377, 314], [4, 8, 417, 398, 376, 355, 355, 355, 278, 278], [4, 2, 413, 359, 344, 344, 322, 269, 269, 200],
      [3, 12, 212, 186, 172, 146, 146, 146, 132, 100], [4, 6, 391, 368, 340, 340, 313, 272, 272, 272], [5, 16, 499, 490, 465, 465, 413, 413, 399, 340],
      [3, 14, 223, 181, 149, 149, 135, 135, 92, 92], [4, 10, 415, 387, 357, 332, 332, 306, 306, 235], [4, 4, 436, 425, 397, 355, 355, 291, 291, 220]] },
  { id: 'pinehurst7', name: 'Pinehurst No. 7', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['gold', 'blue', 'jones', 'white', 'fairwoods', 'green', 'greenred', 'red', 'fairlady', 'yellow'], teeNames: { greenred: 'Green/Red' },
    hcpByTee: teeRow(['red', 'fairlady', 'yellow'], [9, 7, 15, 5, 17, 11, 1, 3, 13, 14, 12, 8, 18, 4, 2, 16, 10, 6]),
    card: [[5, 5, 520, 493, 493, 476, 476, 460, 420, 420, 420, 318], [4, 1, 462, 440, 411, 411, 391, 391, 323, 323, 213, 213], [4, 13, 406, 387, 387, 367, 367, 295, 295, 285, 285, 184],
      [4, 11, 418, 405, 405, 386, 340, 340, 340, 322, 217, 217], [3, 17, 205, 179, 145, 145, 145, 111, 111, 103, 103, 103], [4, 3, 479, 463, 438, 438, 411, 411, 353, 353, 228, 228],
      [4, 9, 394, 365, 365, 329, 329, 291, 261, 261, 261, 215], [5, 7, 543, 517, 517, 495, 495, 445, 445, 402, 402, 305], [3, 15, 191, 174, 153, 153, 153, 124, 113, 113, 113, 113],
      [4, 6, 399, 370, 370, 337, 316, 316, 294, 294, 294, 188], [4, 10, 421, 395, 380, 380, 380, 323, 323, 286, 286, 229], [5, 4, 525, 503, 503, 464, 464, 431, 431, 405, 305, 305],
      [3, 16, 207, 189, 165, 165, 98, 98, 98, 91, 91, 91], [4, 8, 408, 388, 388, 364, 364, 337, 314, 314, 314, 203], [4, 14, 435, 413, 387, 387, 366, 366, 326, 326, 233, 233],
      [3, 18, 197, 177, 177, 149, 128, 128, 128, 117, 117, 117], [4, 2, 406, 392, 373, 373, 352, 352, 308, 308, 217, 217], [5, 12, 600, 574, 528, 528, 528, 490, 490, 460, 354, 354]] },
  { id: 'pinehurst8', name: 'Pinehurst No. 8', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['gold', 'blue', 'white', 'centennial', 'green', 'red'],
    hcpByTee: teeRow(['red'], [11, 7, 9, 1, 15, 3, 13, 17, 5, 2, 6, 16, 14, 4, 18, 10, 12, 8]),
    card: [[4, 15, 361, 334, 316, 316, 302, 281], [5, 9, 559, 532, 502, 502, 492, 418], [4, 11, 382, 374, 358, 339, 339, 301],
      [4, 5, 464, 437, 408, 406, 379, 338], [3, 17, 149, 138, 115, 116, 98, 94], [5, 1, 605, 585, 565, 453, 453, 450],
      [4, 13, 370, 346, 323, 323, 313, 271], [3, 7, 236, 204, 181, 155, 155, 81], [4, 3, 442, 416, 392, 328, 328, 323],
      [4, 6, 441, 416, 387, 387, 358, 339], [5, 4, 579, 573, 550, 513, 513, 429], [4, 18, 373, 353, 335, 320, 297, 289],
      [3, 12, 204, 181, 165, 165, 132, 126], [4, 8, 404, 363, 363, 352, 352, 307], [3, 16, 187, 165, 145, 145, 131, 125],
      [4, 10, 398, 368, 325, 332, 311, 286], [5, 14, 500, 489, 464, 464, 456, 399], [4, 2, 445, 420, 417, 396, 396, 296]] },
  { id: 'pinehurst9', name: 'Pinehurst No. 9', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    tees: ['gold', 'blue', 'white', 'national', 'green', 'red', 'goldenbear', 'yellow'], teeNames: { goldenbear: 'Golden Bear' },
    hcpByTee: teeRow(['red', 'goldenbear', 'yellow'], [3, 9, 15, 1, 17, 7, 13, 11, 5, 10, 4, 18, 8, 16, 2, 12, 6, 14]),
    card: [[4, 5, 411, 394, 375, 296, 296, 270, 270, 231], [3, 13, 190, 180, 168, 168, 161, 102, 102, 102], [4, 7, 404, 364, 327, 327, 304, 269, 269, 221],
      [5, 1, 572, 548, 527, 498, 498, 414, 274, 274], [4, 3, 431, 389, 375, 342, 342, 307, 307, 202], [4, 11, 421, 389, 361, 361, 316, 310, 310, 219],
      [4, 9, 419, 373, 355, 355, 320, 275, 218, 218], [5, 15, 536, 503, 488, 488, 453, 386, 306, 306], [3, 17, 176, 160, 142, 122, 122, 91, 91, 91],
      [5, 10, 515, 490, 457, 423, 423, 370, 276, 276], [4, 14, 423, 390, 337, 337, 314, 291, 291, 237], [3, 18, 175, 160, 151, 151, 132, 101, 101, 101],
      [4, 6, 437, 396, 349, 349, 326, 277, 215, 215], [4, 2, 417, 402, 375, 329, 329, 318, 318, 214], [5, 12, 530, 503, 479, 479, 404, 359, 300, 300],
      [4, 8, 384, 357, 317, 317, 309, 268, 268, 174], [3, 16, 219, 195, 179, 148, 148, 139, 139, 139], [4, 4, 446, 414, 385, 341, 341, 332, 247, 247]] },
  { id: 'pinehurst10', name: 'Pinehurst No. 10', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    namesForSearch: 'Sandmines Aberdeen',
    tees: ['blue', 'bluewhite', 'white', 'whitegreen', 'green', 'greenred', 'greenredw', 'red'], teeNames: { bluewhite: 'Blue/White', whitegreen: 'White/Green', greenred: 'Green/Red', greenredw: 'Green/Red (W)' },
    hcpByTee: teeRow(['greenredw', 'red'], [3, 15, 9, 13, 7, 1, 17, 11, 5, 14, 16, 6, 2, 10, 8, 12, 18, 4]),
    card: [[4, 5, 447, 400, 400, 351, 351, 336, 336, 336], [3, 13, 182, 182, 163, 163, 129, 129, 129, 100], [5, 11, 555, 532, 532, 492, 492, 443, 443, 443],
      [4, 15, 342, 342, 308, 308, 300, 300, 300, 260], [4, 9, 400, 400, 374, 374, 348, 348, 348, 306], [4, 1, 489, 437, 437, 415, 415, 364, 364, 364],
      [3, 17, 150, 150, 122, 122, 100, 100, 100, 82], [4, 7, 385, 385, 357, 357, 268, 268, 268, 242], [4, 3, 468, 439, 439, 431, 431, 309, 309, 309],
      [5, 6, 634, 585, 585, 536, 536, 428, 428, 428], [3, 14, 182, 170, 170, 147, 147, 123, 123, 123], [5, 16, 544, 544, 494, 494, 450, 450, 450, 415],
      [4, 2, 508, 483, 483, 448, 448, 344, 344, 344], [3, 10, 264, 224, 224, 213, 213, 174, 174, 174], [4, 12, 385, 385, 361, 361, 353, 353, 353, 319],
      [4, 4, 477, 443, 443, 352, 352, 312, 312, 312], [3, 18, 175, 175, 142, 142, 107, 107, 107, 101], [4, 8, 433, 433, 405, 405, 345, 345, 345, 327]] },
  { id: 'cradle', name: 'Pinehurst, The Cradle', place: 'Pinehurst, North Carolina', credit: pinehurstCredit,
    note: 'Nine par threes, from 56 to 127 yards.',
    tees: ['white'], teeNames: { white: 'Cradle' },
    card: [[3, 1, 113], [3, 5, 85], [3, 7, 66],
      [3, 2, 127], [3, 9, 56], [3, 8, 58],
      [3, 4, 92], [3, 6, 80], [3, 3, 112]] },
  { id: 'thistle', name: 'Pinehurst, Thistle Dhu', place: 'Pinehurst, North Carolina', putting: true,
    credit: 'Map © OpenStreetMap contributors (ODbL). NC OneMap elevation and imagery, USDA NAIP. Putting routes, distances and par are estimated for the game.',
    namesForSearch: 'Putting course putter',
    note: 'An 18-hole putting loop on one rolling green. Cup positions and routes are estimates.',
    tees: ['white'], teeNames: { white: 'Putting' },
    card: [[2, 1, 11], [2, 2, 25], [2, 3, 21], [2, 4, 11], [2, 5, 20], [2, 6, 18],
      [2, 7, 11], [2, 8, 22], [2, 9, 22], [2, 10, 19], [2, 11, 22], [2, 12, 15],
      [2, 13, 28], [2, 14, 19], [2, 15, 17], [2, 16, 21], [2, 17, 10], [2, 18, 21]] },
  { id: 'banff', name: 'Fairmont Banff Springs, Stanley Thompson', place: 'Banff, Alberta, Canada', credit: banffCredit,
    namesForSearch: 'Banff Springs Golf Course Rundle Sulphur Rockies', far: 'banff',
    note: 'Play the Rundle and Sulphur nines, including the carry across Devil’s Cauldron on the fourth.',
    names: ['Peechee', 'Rundle', 'Gibraltar', 'Devil’s Cauldron', 'Trough', 'Fairholm', 'Hoodoo', 'Papoose', 'Jinx', 'Little Bow', 'Magpie', 'Big Bow', 'Sulphur', 'Wampum', 'Spray', 'Goat', 'Sarcee', 'Windy'],
    tees: ['black', 'blackwhite', 'white', 'whitegold', 'gold', 'goldred', 'red'], teeNames: { blackwhite: 'Black/White', whitegold: 'White/Gold', goldred: 'Gold/Red' },
    card: [[4, 9, 414, 414, 383, 383, 353, 291, 291], [3, 15, 171, 147, 147, 147, 127, 127, 80], [5, 3, 528, 501, 501, 465, 465, 399, 399],
      [3, 13, 192, 165, 165, 165, 79, 79, 79], [4, 5, 424, 424, 391, 359, 359, 293, 293], [4, 11, 373, 373, 344, 344, 307, 240, 240],
      [5, 1, 602, 540, 540, 517, 517, 438, 438], [3, 17, 150, 150, 125, 125, 91, 91, 91], [5, 7, 501, 458, 458, 458, 407, 407, 350],
      [3, 10, 218, 197, 197, 128, 128, 128, 83], [4, 12, 417, 417, 389, 389, 357, 302, 302], [4, 8, 442, 414, 414, 390, 390, 323, 323],
      [3, 16, 225, 191, 191, 191, 149, 149, 101], [4, 2, 440, 440, 411, 411, 354, 300, 300], [4, 4, 475, 405, 405, 405, 405, 329, 329],
      [4, 14, 414, 385, 385, 348, 348, 280, 280], [4, 18, 374, 374, 337, 337, 314, 314, 252], [5, 6, 578, 578, 552, 457, 457, 396, 396]] },
  { id: 'tunnel', name: 'Fairmont Banff Springs, Tunnel Mountain', place: 'Banff, Alberta, Canada', credit: banffCredit,
    namesForSearch: 'Banff Springs Golf Course Tunnel Mountain Nine Rockies', far: 'banff',
    names: ['Prettie', 'Aylmer', 'Wapiti', 'Bourgeau', 'Cascade', 'Grotto', 'Norquay', 'Tunnel', 'Castle'],
    tees: ['black', 'blackwhite', 'white', 'whitegold', 'gold', 'goldred', 'red'], teeNames: { blackwhite: 'Black/White', whitegold: 'White/Gold', goldred: 'Gold/Red' },
    card: [[4, 11, 381, 381, 365, 365, 349, 349, 274], [4, 15, 362, 339, 339, 316, 316, 316, 248], [5, 1, 541, 507, 507, 507, 474, 364, 364],
      [3, 13, 190, 166, 166, 140, 140, 134, 134], [4, 5, 386, 386, 367, 355, 355, 355, 276], [5, 9, 469, 469, 433, 433, 401, 401, 316],
      [4, 7, 400, 364, 364, 364, 304, 264, 264], [3, 17, 136, 136, 118, 118, 102, 102, 98], [4, 3, 422, 404, 404, 365, 365, 278, 278]] },
  { id: 'sawgrass', name: 'TPC Sawgrass, THE PLAYERS Stadium Course', short: 'TPC Sawgrass', place: 'Ponte Vedra Beach, Florida',
    namesForSearch: 'Sawgrass Stadium Jacksonville FL The Players Championship',
    note: 'Take on the lake at 16, the island green at 17 and the long curve of the shoreline on 18.',
    credit: 'TPC Sawgrass scorecard. Map © OpenStreetMap contributors (ODbL). Terrain from USGS 3DEP and vegetation estimated from USDA NAIP.',
    tees: ['players', 'blue', 'bluewhite', 'white', 'whitegreen', 'green'],
    teeNames: { players: 'The Players', bluewhite: 'Blue/White', whitegreen: 'White/Green' },
    card: [[4, 11, 424, 394, 360, 360, 360, 292], [5, 15, 555, 507, 507, 469, 469, 381], [3, 17, 182, 160, 160, 134, 134, 97],
      [4, 9, 387, 359, 359, 324, 263, 263], [4, 3, 469, 446, 422, 422, 360, 360], [4, 13, 413, 360, 360, 333, 333, 269],
      [4, 1, 450, 407, 382, 382, 329, 329], [3, 7, 236, 195, 168, 168, 168, 121], [5, 5, 601, 546, 546, 522, 453, 453],
      [4, 12, 419, 392, 392, 351, 247, 247], [5, 8, 573, 519, 469, 469, 395, 395], [4, 16, 365, 332, 332, 296, 296, 243],
      [3, 18, 183, 156, 156, 141, 141, 109], [4, 4, 485, 436, 377, 377, 334, 334], [4, 6, 470, 421, 366, 366, 366, 288],
      [5, 10, 537, 486, 486, 470, 410, 410], [3, 14, 141, 128, 128, 115, 115, 92], [4, 2, 462, 426, 426, 387, 336, 336]] },
  { id: 'lofoten', name: 'Lofoten Links', place: 'Gimsøy, Norway', far: true,
    namesForSearch: 'Norway Norge Lofoten Golf Links Gimsøy Gimsoy Gimsøysand Gimsoysand Hov Arctic',
    note: 'Aim for the green on the rocky point at the second, then play along the Norwegian Sea beneath Hoven.',
    credit: 'Lofoten Links scorecard (metres converted to yards). Map © OpenStreetMap contributors (ODbL). Terrain adapted from Kartverket DTM (CC BY 4.0).',
    tees: ['white', 'yellow', 'blue', 'red'], teeNames: { white: '61', yellow: '55', blue: '48', red: '42' },
    card: [[4, 15, 329, 314, 297, 214], [3, 7, 151, 147, 121, 106], [4, 13, 459, 332, 313, 292],
      [4, 11, 410, 341, 302, 259], [4, 9, 376, 340, 295, 248], [3, 17, 163, 159, 142, 92],
      [5, 3, 526, 491, 425, 425], [5, 1, 566, 521, 454, 428], [4, 5, 351, 328, 284, 284],
      [4, 10, 375, 344, 299, 257], [4, 8, 419, 390, 309, 255], [3, 6, 243, 220, 163, 107],
      [5, 16, 523, 478, 420, 384], [4, 2, 417, 357, 353, 282], [4, 14, 349, 309, 299, 255],
      [4, 4, 470, 440, 340, 340], [3, 18, 160, 143, 126, 117], [4, 12, 375, 360, 311, 265]] },
  ...keithNines.map((_, i) => keithRoute(i))
];
const list = COURSES.map(({ card, tees, teeNames, names, ...c }) => ({ ...c, tees: tees.map((key, i) => ({ key, name: teeNames?.[key] || key[0].toUpperCase() + key.slice(1), total: card.reduce((s, r) => s + r[i + 2], 0) })), holes: card.map(([par, hcp, ...y], i) => ({ n: i + 1, par, hcp, ...(names && { name: names[i] }), yards: Object.fromEntries(tees.map((k, j) => [k, y[j]])) })) }));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** base64 zlib -> bytes */
async function unpack(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
/** heights: low bytes then high bytes of the second difference (each cell predicted from its left, upper and upper-left neighbours) */
function heights(b, w, h, q, base) { const n = w * h, v = new Int32Array(n), H = new Float32Array(n); for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) { v[i] = ((b[i] | b[i + n] << 8) << 16 >> 16) + (x ? v[i - 1] : 0) + (j ? v[i - w] : 0) - (x && j ? v[i - w - 1] : 0); H[i] = base + v[i] * q; } return H; }
const undiff = (b, w, h) => { for (let j = 0; j < h; j++) for (let i = 3; i < w * 3; i++) b[j * w * 3 + i] += b[j * w * 3 + i - 3]; return b; };

async function fetchData(key) { if (!root.COURSE_DATA?.[key]) await root.loadScript('js/data/course-' + key + '.js', true); const d = root.COURSE_DATA[key]; delete root.COURSE_DATA[key]; return d; }
// The renderer and the ball use the same deck, including arched spans.
const deckHeight = ({ ya, yb, rise = 0 }, t) => ya + (yb - ya) * t + 4 * rise * t * (1 - t);
async function build(key) {
  const d = await fetchData(key), [hb, codes, rgb] = await Promise.all([unpack(d.H), unpack(d.codes), d.macro ? unpack(d.macro.rgb) : null]), { X0, Z0, W, D, hw, hh, hres, tw, th, res } = d, H = heights(hb, hw, hh, d.q, d.base);
  for (let i = tw; i < codes.length; i++) codes[i] ^= codes[i - tw];
  const sea = d.sea !== false, ponds = (d.ponds || []).map(q => { const xs = q.p.map(a => a[0]), zs = q.p.map(a => a[1]); return { ...q, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  /** water level at a spot that is water: the sea, else the pond or creek piece it lies in (or the nearest one) */
  function waterY(x, z) { if (sea && !ponds.length) return 0; let y = 0, m = 1e9; for (const q of ponds) { const g = Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)); if (!g && inside(q.p, x, z)) return q.y; const e = g + .01 * Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z); if (e < m) { m = e; y = q.y; } } return sea ? 0 : y; }
  // Catmull-Rom through the 1 m samples, so slopes are continuous and a putt never feels the grid. G holds d/dx, d/dz of the last call.
  const wx = new Float64Array(8), wz = new Float64Array(8), G = [0, 0];
  const weights = (t, w) => { const a = t * t, b = a * t; w[0] = (-b + 2 * a - t) / 2; w[1] = (3 * b - 5 * a + 2) / 2; w[2] = (-3 * b + 4 * a + t) / 2; w[3] = (b - a) / 2; w[4] = (-3 * a + 4 * t - 1) / 2; w[5] = (9 * a - 10 * t) / 2; w[6] = (-9 * a + 8 * t + 1) / 2; w[7] = (3 * a - 2 * t) / 2; };
  // Building the terrain asks only for heights, five per vertex. At grid
  // crossings the cubic reduces to a single sample or one interpolated row.
  function row(r, i) {
    return wx[0] * H[r + Math.max(0, i - 1)] + wx[1] * H[r + i] +
      wx[2] * H[r + i + 1] + wx[3] * H[r + Math.min(hw - 1, i + 2)];
  }
  function height(x, z) {
    const u = clamp((x - X0) / hres, 0, hw - 1.0001), v = clamp((z - Z0) / hres, 0, hh - 1.0001);
    const i = u | 0, j = v | 0, r = j * hw;
    if (u === i && v === j) return H[r + i];
    if (u !== i) weights(u - i, wx);
    if (v === j) return row(r, i);
    weights(v - j, wz);
    const prev = Math.max(0, j - 1) * hw, last = Math.min(hh - 1, j + 2) * hw;
    if (u === i) return wz[0] * H[prev + i] + wz[1] * H[r + i] + wz[2] * H[r + hw + i] + wz[3] * H[last + i];
    return wz[0] * row(prev, i) + wz[1] * row(r, i) + wz[2] * row(r + hw, i) + wz[3] * row(last, i);
  }
  function heightAndSlope(x, z) {
    const u = clamp((x - X0) / hres, 0, hw - 1.0001), v = clamp((z - Z0) / hres, 0, hh - 1.0001), i = u | 0, j = v | 0; weights(u - i, wx); weights(v - j, wz); let h = 0, gx = 0, gz = 0;
    for (let b = 0; b < 4; b++) { const r = clamp(j + b - 1, 0, hh - 1) * hw; let s = 0, e = 0; for (let a = 0; a < 4; a++) { const k = H[r + clamp(i + a - 1, 0, hw - 1)]; s += wx[a] * k; e += wx[a + 4] * k; } h += wz[b] * s; gx += wz[b] * e; gz += wz[b + 4] * s; }
    G[0] = gx / hres; G[1] = gz / hres; return h;
  }
  function type(x, z) { const a = (x - X0) / res, b = (z - Z0) / res, c = codes[clamp(Math.floor(b), 0, th - 1) * tw + clamp(Math.floor(a), 0, tw - 1)]; return (a < 0 || b < 0 || a >= tw || b >= th) && c !== 6 ? 'ob' : TYPES[c]; }
  const bridges = d.bridges || [], hole = d.hole;
  function deck(x, z) {
    for (const bridge of bridges) {
      const { a, b, w, ya, yb, rise } = bridge, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len);
      if (t < 0 || t > 1 || Math.abs((x - a[0]) * dz - (z - a[1]) * dx) > len * w / 2) continue;
      const slope = rise ? (yb - ya + 4 * rise * (1 - 2 * t)) / len : 0, ny = 1 / Math.hypot(1, slope);
      return { h: deckHeight(bridge, t), nx: -slope * ny * dx / len, ny, nz: -slope * ny * dz / len, type: 'path' };
    }
    return null;
  }
  /** what a ball meets: the turf, or the water surface (height() is the bed there) */
  function ground(x, z) { if (bridges.length) { const b = deck(x, z); if (b) return b; } const t = type(x, z); if (t === 'water') return { h: waterY(x, z), nx: 0, ny: 1, nz: 0, type: t }; const h = heightAndSlope(x, z), l = Math.hypot(G[0], 1, G[1]); return { h, nx: -G[0] / l, ny: 1 / l, nz: -G[1] / l, type: t }; }
  // Locate clubhouse footprints in the local coordinates of each hole. Use the
  // same improved roof height for the renderer and for obstacle collisions.
  const hall = { 'augusta-1': [75, 8], 'augusta-9': [-110, -441], 'bryan-18': [-102, -425] }[d.id];
  const buildings = !hall ? d.buildings : d.buildings.map(b => {
    const x = b.p.reduce((a, p) => a + p[0], 0) / b.p.length;
    const z = b.p.reduce((a, p) => a + p[1], 0) / b.p.length;
    return Math.hypot(x - hall[0], z - hall[1]) < 4 ? { ...b, clubhouse: true, h: Math.max(8.2, b.h) } : b;
  });
  return { id: d.id, course: true, sea, ponds: d.ponds || [], bridges, region: d.region || 'coast', waterY, X0, Z0, W, D, height, type, ground, smooth, hole, pin: k => { const p = hole.pins[(k || 0) % hole.pins.length]; return { x: p[0], z: p[1], h: height(p[0], p[1]) }; },
    codes, tw, th, res, H, hw, hh, hres, trees: d.id === 'sawgrass-17' ? [...d.trees, [34, -90, 10, 0, 5]] : d.trees, buildings, geo: d.geo, macro: rgb && { w: d.macro.w, h: d.macro.h, rgb: undiff(rgb, d.macro.w, d.macro.h) } };
}
/** surrounding country, geographic (row 0 north, samples at cell centres); colour is stored at half size, 6 bits */
async function buildFar(key) {
  const d = await fetchData(key); return { levels: await Promise.all(d.levels.map(async l => {
    const [hb, cb] = await Promise.all([unpack(l.H), unpack(l.rgb)]), { w, h, cw } = l, rgb = new Uint8Array(w * h * 3), m = cw * cw;
    for (let k = 0; k < 3; k++) for (let j = 0; j < cw; j++) for (let i = 1; i < cw; i++) cb[k * m + j * cw + i] += cb[k * m + j * cw + i - 1];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = clamp((i - .5) / 2, 0, cw - 1.001), v = clamp((j - .5) / 2, 0, cw - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, o = b * cw + a; for (let k = 0; k < 3; k++) { const q = k * m + o; rgb[(j * w + i) * 3 + k] = 4 * ((cb[q] * (1 - s) + cb[q + 1] * s) * (1 - t) + (cb[q + cw] * (1 - s) + cb[q + cw + 1] * s) * t); } }
    return { e0: l.e0, n0: l.n0, res: l.res, w, h, H: heights(hb, w, h, l.q, 0), rgb }; })) };
}
// Active scenes hold their own site. Keep just a few decoded holes for
// backtracking and next-hole prefetch. Pending requests must never be evicted.
// Node's offline tools load the data via require(), which only runs each file once.
const pending = new Map(), recent = new Map(), limit = typeof document === 'undefined' ? Infinity : 4;
function once(key, buildSite) {
  if (recent.has(key)) {
    const item = recent.get(key);
    recent.delete(key); recent.set(key, item);
    return item;
  }
  if (pending.has(key)) return pending.get(key);
  const promise = buildSite(key).then(site => {
    recent.set(key, promise);
    if (recent.size > limit) recent.delete(recent.keys().next().value);
    return site;
  }).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}
// Two routes can share a physical hole. Cache its terrain once while the
// scorecard, tee markers and round saves use the number on the selected route.
const byId = new Map(list.map(c => [c.id, c]));
// A second lap gets its own scores and pin draw. Rank each green in
// difficulty order, then alternate odd/even stroke indexes across laps.
const twoLaps = new Map();
for (const course of list.filter(c => c.holes.length === 9)) {
  const ranks = course.holes.map(h => h.hcp).sort((a, b) => a - b);
  twoLaps.set(course.id, [0, 1].flatMap(lap => course.holes.map(h => ({
    ...h, n: h.n + lap * 9, hcp: ranks.indexOf(h.hcp) * 2 + 1 + lap
  }))));
}
function dataKey(id, n) {
  const c = byId.get(id);
  if (twoLaps.has(id) && n > 9 && n <= 18) return id + '-' + (n - 9);
  return c?.offsets ? 'keithhills-' + (c.offsets[n > 9 ? 1 : 0] + (n - 1) % 9 + 1) : id + '-' + n;
}
async function load(id, n) {
  const site = await once(dataKey(id, n), build), route = byId.get(id);
  if (route?.putting) return { ...site, putting: true };
  if (!route?.offsets && n === site.hole.n) return site;
  const { hcp, name } = (twoLaps.get(id) || route.holes)[n - 1];
  return { ...site, id: id + '-' + n, hole: { ...site.hole, n, hcp, name } };
}
// Tournament and forward tees can change par and handicap as well as length.
// Keep the shared course and the cached terrain immutable between rounds.
function forTee(course, tee, count = course.holes.length) {
  const pars = course.parByTee?.[tee], ranks = course.hcpByTee?.[tee];
  const holes = (count === 18 && twoLaps.get(course.id) || course.holes).slice(0, count);
  return { ...course, holes: pars || ranks ? holes.map((h, i) => ({
    ...h, par: pars?.[i] ?? h.par, hcp: ranks?.[i] ?? h.hcp
  })) : holes };
}
function farKey(id) {
  const key = byId.get(id)?.far;
  return key === true ? id : key || null;
}
const api = { TYPES, list, forTee, farKey, deckHeight, credit: list[0].credit, dataKey, load, far: id => farKey(id) ? once(farKey(id) + '-far', buildFar) : Promise.resolve(null) };
if (typeof module !== 'undefined') module.exports = api; else root.Course = api;
})(globalThis);
