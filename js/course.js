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
const COURSES = [
  { id: 'pebble', name: 'Pebble Beach, front nine', short: 'Pebble Beach', place: 'Pebble Beach, California', note: 'The front nine, along Carmel Bay', far: true, credit: 'Course map © OpenStreetMap contributors. Elevation and imagery: USGS.', tees: ['blue', 'gold', 'white', 'green', 'red'],
    card: [[4, 6, 378, 349, 337, 328, 310], [5, 10, 509, 491, 458, 428, 358], [4, 12, 397, 381, 340, 291, 285], [4, 16, 333, 308, 295, 251, 197], [3, 14, 189, 145, 134, 125, 111], [5, 2, 498, 490, 465, 457, 420], [3, 18, 107, 98, 94, 90, 87], [4, 4, 416, 388, 364, 354, 349], [4, 8, 483, 463, 436, 362, 350]] },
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
  function waterY(x, z) { if (sea) return 0; let y = 0, m = 1e9; for (const q of ponds) { const g = Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)); if (!g && inside(q.p, x, z)) return q.y; const e = g + .01 * Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z); if (e < m) { m = e; y = q.y; } } return y; }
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
    codes, tw, th, res, H, hw, hh, hres, trees: d.trees, buildings, geo: d.geo, macro: rgb && { w: d.macro.w, h: d.macro.h, rgb: undiff(rgb, d.macro.w, d.macro.h) } };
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
const routes = new Map(list.filter(c => c.offsets).map(c => [c.id, c]));
function dataKey(id, n) {
  const c = routes.get(id);
  return c ? 'keithhills-' + (c.offsets[n > 9 ? 1 : 0] + (n - 1) % 9 + 1) : id + '-' + n;
}
async function load(id, n) {
  const site = await once(dataKey(id, n), build), route = routes.get(id);
  if (!route) return site;
  const { hcp, name } = route.holes[n - 1];
  return { ...site, id: id + '-' + n, hole: { ...site.hole, n, hcp, name } };
}
const api = { TYPES, list, deckHeight, credit: list[0].credit, dataKey, load, far: id => list.find(c => c.id === id)?.far ? once(id + '-far', buildFar) : Promise.resolve(null) };
if (typeof module !== 'undefined') module.exports = api; else root.Course = api;
})(globalThis);
