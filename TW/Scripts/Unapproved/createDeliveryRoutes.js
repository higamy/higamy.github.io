/*
 * Create delivery routes (Account Manager > Market > trading routes) from a fixed plan.
 *
 * How to use: run on any in-game page while logged in. A panel opens, reads the routes that
 * already exist (one request), then creates ONE route per click of "Create next route".
 * The button has focus, so holding Enter keeps creating routes, like the resource balancer.
 * There is always at least REQUEST_GAP_MS (never less than 200 ms) between requests.
 *
 * Safe to re-run: routes that already exist (same start and target village) are skipped.
 * Nothing is ever deleted. If old routes would push the total past MAX_ROUTES the script
 * refuses to start, so delete the old routes on the Market Manager page first.
 *
 * Plan generated: 2026-11-30, 250 routes, north mint 439|377, south mint 446|412
 */
(function () {
    'use strict';

    // ------------------------------------------------------------------ settings
    const REQUEST_GAP_MS = 250;     // pause between requests; anything below 200 is raised to 200
    const MIN_GAP_MS = 200;         // the game rejects requests that are closer together than this
    const MAX_ROUTES = 250;         // account-wide limit on trading routes
    const AUTO = false;             // false: one route per click / Enter. true: keep going without clicks (same gap)
    const ROUTE_TIME = '0.001';     // "time" field of a recurring route; 0.001 fires about every 2 minutes
    const RECURRING = true;
    const ARRIVAL_TIME = true;      // same as the routes created by hand

    // [startVillageId, startX, startY, targetX, targetY, wood, clay, iron, startName, targetName]
    const ROUTES = [
        [18626, 439, 378, 439, 377, 26000, 26000, 26000, "091 Noble", "* NORTH MINT 041 Noble"],
        [18972, 438, 378, 439, 377, 32666, 32666, 32668, "166 Noble", "* NORTH MINT 041 Noble"],
        [19760, 438, 375, 439, 377, 26000, 26000, 26000, "168 Noble", "* NORTH MINT 041 Noble"],
        [18095, 437, 379, 439, 377, 26000, 26000, 26000, "075 Noble", "* NORTH MINT 041 Noble"],
        [18394, 438, 380, 439, 377, 26000, 26000, 26000, "164 Noble", "* NORTH MINT 041 Noble"],
        [17282, 441, 380, 439, 377, 26000, 26000, 26000, "158 Noble", "* NORTH MINT 041 Noble"],
        [16933, 439, 381, 439, 377, 26000, 26000, 26000, "155 Noble", "* NORTH MINT 041 Noble"],
        [17655, 443, 377, 439, 377, 26000, 26000, 26000, "256 Noble", "* NORTH MINT 041 Noble"],
        [17071, 440, 381, 439, 377, 26000, 26000, 26000, "156 Noble", "* NORTH MINT 041 Noble"],
        [18144, 443, 374, 439, 377, 26000, 26000, 26000, "163 Noble", "* NORTH MINT 041 Noble"],
        [16368, 442, 381, 439, 377, 26000, 26000, 26000, "177 Noble", "* NORTH MINT 041 Noble"],
        [17737, 443, 380, 439, 377, 26000, 26000, 26000, "213 Noble", "* NORTH MINT 041 Noble"],
        [18606, 436, 381, 439, 377, 26000, 26000, 26000, "264 Noble", "* NORTH MINT 041 Noble"],
        [10087, 446, 411, 446, 412, 26000, 26000, 26000, "078 Noble", "* SOUTH MINT 228 Noble"],
        [9505, 448, 412, 446, 412, 26000, 26000, 26000, "020 Noble", "* SOUTH MINT 228 Noble"],
        [9629, 447, 414, 446, 412, 26000, 26000, 26000, "052 Noble", "* SOUTH MINT 228 Noble"],
        [9400, 447, 415, 446, 412, 26000, 26000, 26000, "050 Noble", "* SOUTH MINT 228 Noble"],
        [10729, 443, 411, 446, 412, 26000, 26000, 26000, "063 Noble", "* SOUTH MINT 228 Noble"],
        [9550, 449, 414, 446, 412, 26000, 26000, 26000, "051 Noble", "* SOUTH MINT 228 Noble"],
        [10176, 446, 408, 446, 412, 26000, 26000, 26000, "097 Noble", "* SOUTH MINT 228 Noble"],
        [9626, 450, 413, 446, 412, 26000, 26000, 26000, "022 Noble", "* SOUTH MINT 228 Noble"],
        [9662, 450, 411, 446, 412, 26000, 26000, 26000, "032 Noble", "* SOUTH MINT 228 Noble"],
        [10411, 447, 408, 446, 412, 26000, 26000, 26000, "033 Noble", "* SOUTH MINT 228 Noble"],
        [10111, 445, 408, 446, 412, 26000, 26000, 26000, "057 Noble", "* SOUTH MINT 228 Noble"],
        [8680, 449, 415, 446, 412, 26000, 26000, 26000, "019 Noble", "* SOUTH MINT 228 Noble"],
        [9804, 449, 409, 446, 412, 26000, 26000, 26000, "053 Noble", "* SOUTH MINT 228 Noble"],
        [10679, 443, 409, 446, 412, 26000, 26000, 26000, "062 Noble", "* SOUTH MINT 228 Noble"],
        [9958, 450, 410, 446, 412, 26000, 26000, 26000, "025 Noble", "* SOUTH MINT 228 Noble"],
        [10336, 444, 408, 446, 412, 26000, 26000, 26000, "060 Noble", "* SOUTH MINT 228 Noble"],
        [9290, 449, 416, 446, 412, 26000, 26000, 26000, "049 Noble", "* SOUTH MINT 228 Noble"],
        [16875, 435, 384, 439, 377, 26000, 26000, 26000, "250 Noble", "* NORTH MINT 041 Noble"],
        [16959, 447, 376, 439, 377, 26000, 26000, 26000, "251 Noble", "* NORTH MINT 041 Noble"],
        [16863, 445, 383, 439, 377, 26000, 26000, 26000, "154 Noble", "* NORTH MINT 041 Noble"],
        [15964, 447, 380, 439, 377, 26000, 26000, 26000, "089 Noble", "* NORTH MINT 041 Noble"],
        [17760, 447, 374, 439, 377, 26000, 26000, 26000, "259 Noble", "* NORTH MINT 041 Noble"],
        [19592, 444, 370, 439, 377, 26000, 26000, 26000, "268 Noble", "* NORTH MINT 041 Noble"],
        [22015, 432, 372, 439, 377, 26000, 26000, 26000, "276 Noble", "* NORTH MINT 041 Noble"],
        [19481, 430, 377, 439, 377, 26000, 26000, 26000, "223 Noble", "* NORTH MINT 041 Noble"],
        [17148, 448, 379, 439, 377, 26000, 26000, 26000, "157 Noble", "* NORTH MINT 041 Noble"],
        [20312, 437, 368, 439, 377, 26000, 26000, 26000, "181 Noble", "* NORTH MINT 041 Noble"],
        [18693, 448, 375, 439, 377, 26000, 26000, 26000, "215 Noble", "* NORTH MINT 041 Noble"],
        [21805, 432, 371, 439, 377, 26000, 26000, 26000, "275 Noble", "* NORTH MINT 041 Noble"],
        [16301, 448, 380, 439, 377, 26000, 26000, 26000, "176 Noble", "* NORTH MINT 041 Noble"],
        [17136, 436, 386, 439, 377, 26000, 26000, 26000, "294 Noble", "* NORTH MINT 041 Noble"],
        [17677, 435, 386, 439, 377, 26000, 26000, 26000, "257 Noble", "* NORTH MINT 041 Noble"],
        [21150, 443, 368, 439, 377, 26000, 26000, 26000, "310 Noble", "* NORTH MINT 041 Noble"],
        [15475, 445, 385, 439, 377, 26000, 26000, 26000, "030 Noble", "* NORTH MINT 041 Noble"],
        [21924, 431, 371, 439, 377, 39000, 39000, 39000, "184 Noble", "* NORTH MINT 041 Noble"],
        [17617, 433, 385, 439, 377, 26000, 26000, 26000, "255 Noble", "* NORTH MINT 041 Noble"],
        [20827, 445, 369, 439, 377, 26000, 26000, 26000, "308 Noble", "* NORTH MINT 041 Noble"],
        [16173, 438, 387, 439, 377, 26000, 26000, 26000, "148 Noble", "* NORTH MINT 041 Noble"],
        [17391, 449, 378, 439, 377, 26000, 26000, 26000, "295 Noble", "* NORTH MINT 041 Noble"],
        [15766, 441, 387, 439, 377, 26000, 26000, 26000, "031 Noble", "* NORTH MINT 041 Noble"],
        [21320, 441, 367, 439, 377, 39000, 39000, 39000, "183 Noble", "* NORTH MINT 041 Noble"],
        [20543, 444, 368, 439, 377, 26000, 26000, 26000, "170 Noble", "* NORTH MINT 041 Noble"],
        [16381, 449, 380, 439, 377, 26000, 26000, 26000, "151 Noble", "* NORTH MINT 041 Noble"],
        [14961, 445, 386, 439, 377, 26000, 26000, 26000, "037 Noble", "* NORTH MINT 041 Noble"],
        [19240, 445, 368, 439, 377, 26000, 26000, 26000, "167 Noble", "* NORTH MINT 041 Noble"],
        [18839, 430, 383, 439, 377, 26000, 26000, 26000, "216 Noble", "* NORTH MINT 041 Noble"],
        [16438, 440, 388, 439, 377, 26000, 26000, 26000, "040 Noble", "* NORTH MINT 041 Noble"],
        [15246, 444, 387, 439, 377, 26000, 26000, 26000, "029 Noble", "* NORTH MINT 041 Noble"],
        [15664, 441, 388, 439, 377, 26000, 26000, 26000, "147 Noble", "* NORTH MINT 041 Noble"],
        [18457, 450, 375, 439, 377, 26000, 26000, 26000, "303 Noble", "* NORTH MINT 041 Noble"],
        [21303, 431, 369, 439, 377, 26000, 26000, 26000, "274 Noble", "* NORTH MINT 041 Noble"],
        [16242, 442, 388, 439, 377, 26000, 26000, 26000, "149 Noble", "* NORTH MINT 041 Noble"],
        [16363, 450, 380, 439, 377, 26000, 26000, 26000, "150 Noble", "* NORTH MINT 041 Noble"],
        [20422, 446, 368, 439, 377, 26000, 26000, 26000, "169 Noble", "* NORTH MINT 041 Noble"],
        [19943, 448, 370, 439, 377, 26000, 26000, 26000, "269 Noble", "* NORTH MINT 041 Noble"],
        [22278, 430, 370, 439, 377, 26000, 26000, 26000, "278 Noble", "* NORTH MINT 041 Noble"],
        [20378, 445, 367, 439, 377, 26000, 26000, 26000, "092 Noble", "* NORTH MINT 041 Noble"],
        [14996, 443, 388, 439, 377, 45666, 45666, 45668, "002 Noble", "* NORTH MINT 041 Noble"],
        [21051, 443, 366, 439, 377, 26000, 26000, 26000, "309 Noble", "* NORTH MINT 041 Noble"],
        [17531, 451, 377, 439, 377, 26000, 26000, 26000, "254 Noble", "* NORTH MINT 041 Noble"],
        [17372, 431, 386, 439, 377, 26000, 26000, 26000, "212 Noble", "* NORTH MINT 041 Noble"],
        [15733, 444, 388, 439, 377, 26000, 26000, 26000, "039 Noble", "* NORTH MINT 041 Noble"],
        [20797, 428, 372, 439, 377, 26000, 26000, 26000, "273 Noble", "* NORTH MINT 041 Noble"],
        [16604, 450, 383, 439, 377, 26000, 26000, 26000, "152 Noble", "* NORTH MINT 041 Noble"],
        [18705, 450, 371, 439, 377, 26000, 26000, 26000, "304 Noble", "* NORTH MINT 041 Noble"],
        [15470, 443, 389, 439, 377, 26000, 26000, 26000, "038 Noble", "* NORTH MINT 041 Noble"],
        [18538, 451, 373, 439, 377, 26000, 26000, 26000, "284 Noble", "* NORTH MINT 041 Noble"],
        [16122, 431, 387, 439, 377, 26000, 26000, 26000, "210 Noble", "* NORTH MINT 041 Noble"],
        [17749, 429, 385, 439, 377, 26000, 26000, 26000, "282 Noble", "* NORTH MINT 041 Noble"],
        [19497, 451, 372, 439, 377, 26000, 26000, 26000, "305 Noble", "* NORTH MINT 041 Noble"],
        [16961, 452, 379, 439, 377, 26000, 26000, 26000, "252 Noble", "* NORTH MINT 041 Noble"],
        [16135, 452, 380, 439, 377, 26000, 26000, 26000, "247 Noble", "* NORTH MINT 041 Noble"],
        [16048, 451, 383, 439, 377, 26000, 26000, 26000, "090 Noble", "* NORTH MINT 041 Noble"],
        [18017, 451, 371, 439, 377, 26000, 26000, 26000, "161 Noble", "* NORTH MINT 041 Noble"],
        [15593, 449, 386, 439, 377, 26000, 26000, 26000, "074 Noble", "* NORTH MINT 041 Noble"],
        [17533, 430, 387, 439, 377, 26000, 26000, 26000, "297 Noble", "* NORTH MINT 041 Noble"],
        [14459, 443, 390, 439, 377, 26000, 26000, 26000, "036 Noble", "* NORTH MINT 041 Noble"],
        [15220, 435, 390, 439, 377, 26000, 26000, 26000, "145 Noble", "* NORTH MINT 041 Noble"],
        [17712, 428, 385, 439, 377, 39000, 39000, 39000, "281 Noble", "* NORTH MINT 041 Noble"],
        [17834, 452, 373, 439, 377, 26000, 26000, 26000, "283 Noble", "* NORTH MINT 041 Noble"],
        [17868, 431, 388, 439, 377, 26000, 26000, 26000, "301 Noble", "* NORTH MINT 041 Noble"],
        [23017, 440, 363, 439, 377, 26000, 26000, 26000, "226 Noble", "* NORTH MINT 041 Noble"],
        [17953, 453, 375, 439, 377, 39000, 39000, 39000, "180 Noble", "* NORTH MINT 041 Noble"],
        [14806, 448, 388, 439, 377, 26000, 26000, 26000, "072 Noble", "* NORTH MINT 041 Noble"],
        [15686, 453, 380, 439, 377, 26000, 26000, 26000, "245 Noble", "* NORTH MINT 041 Noble"],
        [18848, 452, 371, 439, 377, 26000, 26000, 26000, "266 Noble", "* NORTH MINT 041 Noble"],
        [22075, 445, 364, 439, 377, 26000, 26000, 26000, "277 Noble", "* NORTH MINT 041 Noble"],
        [18314, 451, 369, 439, 377, 26000, 26000, 26000, "261 Noble", "* NORTH MINT 041 Noble"],
        [20455, 447, 365, 439, 377, 26000, 26000, 26000, "306 Noble", "* NORTH MINT 041 Noble"],
        [17023, 431, 389, 439, 377, 39000, 39000, 39000, "311 Noble", "* NORTH MINT 041 Noble"],
        [17054, 432, 390, 439, 377, 26000, 26000, 26000, "178 Noble", "* NORTH MINT 041 Noble"],
        [18616, 452, 370, 439, 377, 26000, 26000, 26000, "285 Noble", "* NORTH MINT 041 Noble"],
        [14440, 450, 387, 439, 377, 26000, 26000, 26000, "190 Noble", "* NORTH MINT 041 Noble"],
        [22053, 429, 366, 439, 377, 39000, 39000, 39000, "224 Noble", "* NORTH MINT 041 Noble"],
        [16105, 453, 382, 439, 377, 26000, 26000, 26000, "246 Noble", "* NORTH MINT 041 Noble"],
        [14837, 439, 392, 439, 377, 26000, 26000, 26000, "142 Noble", "* NORTH MINT 041 Noble"],
        [15552, 440, 392, 439, 377, 26000, 26000, 26000, "146 Noble", "* NORTH MINT 041 Noble"],
        [17836, 454, 375, 439, 377, 26000, 26000, 26000, "300 Noble", "* NORTH MINT 041 Noble"],
        [15151, 453, 383, 439, 377, 26000, 26000, 26000, "144 Noble", "* NORTH MINT 041 Noble"],
        [13963, 447, 390, 439, 377, 26000, 26000, 26000, "134 Noble", "* NORTH MINT 041 Noble"],
        [21568, 447, 364, 439, 377, 26000, 26000, 26000, "222 Noble", "* NORTH MINT 041 Noble"],
        [14423, 442, 392, 439, 377, 26000, 26000, 26000, "028 Noble", "* NORTH MINT 041 Noble"],
        [17092, 454, 374, 439, 377, 26000, 26000, 26000, "293 Noble", "* NORTH MINT 041 Noble"],
        [9699, 453, 408, 446, 412, 26000, 26000, 26000, "024 Noble", "* SOUTH MINT 228 Noble"],
        [11258, 450, 405, 446, 412, 26000, 26000, 26000, "106 Noble", "* SOUTH MINT 228 Noble"],
        [11571, 445, 404, 446, 412, 26000, 26000, 26000, "108 Noble", "* SOUTH MINT 228 Noble"],
        [11681, 447, 404, 446, 412, 26000, 26000, 26000, "110 Noble", "* SOUTH MINT 228 Noble"],
        [8591, 453, 416, 446, 412, 26000, 26000, 26000, "187 Noble", "* SOUTH MINT 228 Noble"],
        [10350, 439, 416, 446, 412, 26000, 26000, 26000, "205 Noble", "* SOUTH MINT 228 Noble"],
        [11521, 448, 404, 446, 412, 26000, 26000, 26000, "107 Noble", "* SOUTH MINT 228 Noble"],
        [8053, 451, 419, 446, 412, 26000, 26000, 26000, "043 Noble", "* SOUTH MINT 228 Noble"],
        [10295, 451, 405, 446, 412, 26000, 26000, 26000, "098 Noble", "* SOUTH MINT 228 Noble"],
        [10086, 439, 417, 446, 412, 26000, 26000, 26000, "203 Noble", "* SOUTH MINT 228 Noble"],
        [11590, 442, 404, 446, 412, 26000, 26000, 26000, "109 Noble", "* SOUTH MINT 228 Noble"],
        [10143, 438, 416, 446, 412, 26000, 26000, 26000, "204 Noble", "* SOUTH MINT 228 Noble"],
        [8790, 455, 414, 446, 412, 26000, 26000, 26000, "047 Noble", "* SOUTH MINT 228 Noble"],
        [11312, 448, 403, 446, 412, 26000, 26000, 26000, "172 Noble", "* SOUTH MINT 228 Noble"],
        [9477, 439, 418, 446, 412, 26000, 26000, 26000, "201 Noble", "* SOUTH MINT 228 Noble"],
        [9652, 454, 407, 446, 412, 26000, 26000, 26000, "023 Noble", "* SOUTH MINT 228 Noble"],
        [8343, 451, 420, 446, 412, 26000, 26000, 26000, "044 Noble", "* SOUTH MINT 228 Noble"],
        [10880, 451, 404, 446, 412, 26000, 26000, 26000, "082 Noble", "* SOUTH MINT 228 Noble"],
        [11708, 441, 404, 446, 412, 26000, 26000, 26000, "112 Noble", "* SOUTH MINT 228 Noble"],
        [8585, 455, 415, 446, 412, 26000, 26000, 26000, "077 Noble", "* SOUTH MINT 228 Noble"],
        [10837, 449, 403, 446, 412, 26000, 26000, 26000, "080 Noble", "* SOUTH MINT 228 Noble"],
        [7688, 449, 421, 446, 412, 26000, 26000, 26000, "229 Noble", "* SOUTH MINT 228 Noble"],
        [9693, 455, 408, 446, 412, 26000, 26000, 26000, "313 Noble", "* SOUTH MINT 228 Noble"],
        [10496, 452, 404, 446, 412, 26000, 26000, 26000, "079 Noble", "* SOUTH MINT 228 Noble"],
        [8045, 446, 422, 446, 412, 26000, 26000, 26000, "195 Noble", "* SOUTH MINT 228 Noble"],
        [10192, 438, 418, 446, 412, 26000, 26000, 26000, "239 Noble", "* SOUTH MINT 228 Noble"],
        [11634, 444, 402, 446, 412, 26000, 26000, 26000, "084 Noble", "* SOUTH MINT 228 Noble"],
        [8089, 444, 422, 446, 412, 26000, 26000, 26000, "196 Noble", "* SOUTH MINT 228 Noble"],
        [10849, 451, 403, 446, 412, 26000, 26000, 26000, "081 Noble", "* SOUTH MINT 228 Noble"],
        [7710, 453, 420, 446, 412, 26000, 26000, 26000, "042 Noble", "* SOUTH MINT 228 Noble"],
        [9950, 454, 405, 446, 412, 26000, 26000, 26000, "055 Noble", "* SOUTH MINT 228 Noble"],
        [10664, 452, 403, 446, 412, 26000, 26000, 26000, "061 Noble", "* SOUTH MINT 228 Noble"],
        [8140, 457, 414, 446, 412, 26000, 26000, 26000, "197 Noble", "* SOUTH MINT 228 Noble"],
        [12001, 439, 403, 446, 412, 26000, 26000, 26000, "114 Noble", "* SOUTH MINT 228 Noble"],
        [12813, 443, 401, 446, 412, 26000, 26000, 26000, "123 Noble", "* SOUTH MINT 228 Noble"],
        [10662, 453, 403, 446, 412, 26000, 26000, 26000, "193 Noble", "* SOUTH MINT 228 Noble"],
        [7505, 456, 418, 446, 412, 26000, 26000, 26000, "093 Noble", "* SOUTH MINT 228 Noble"],
        [13246, 442, 401, 446, 412, 26000, 26000, 26000, "128 Noble", "* SOUTH MINT 228 Noble"],
        [12458, 447, 400, 446, 412, 26000, 26000, 26000, "119 Noble", "* SOUTH MINT 228 Noble"],
        [7915, 451, 423, 446, 412, 26000, 26000, 26000, "095 Noble", "* SOUTH MINT 228 Noble"],
        [11931, 448, 400, 446, 412, 26000, 26000, 26000, "065 Noble", "* SOUTH MINT 228 Noble"],
        [12920, 443, 400, 446, 412, 26000, 26000, 26000, "124 Noble", "* SOUTH MINT 228 Noble"],
        [11204, 452, 401, 446, 412, 26000, 26000, 26000, "105 Noble", "* SOUTH MINT 228 Noble"],
        [12124, 440, 401, 446, 412, 26000, 26000, 26000, "115 Noble", "* SOUTH MINT 228 Noble"],
        [12601, 442, 400, 446, 412, 26000, 26000, 26000, "121 Noble", "* SOUTH MINT 228 Noble"],
        [7516, 455, 421, 446, 412, 26000, 26000, 26000, "017 Noble", "* SOUTH MINT 228 Noble"],
        [11028, 455, 403, 446, 412, 26000, 26000, 26000, "083 Noble", "* SOUTH MINT 228 Noble"],
        [11024, 454, 402, 446, 412, 26000, 26000, 26000, "064 Noble", "* SOUTH MINT 228 Noble"],
        [7705, 456, 420, 446, 412, 26000, 26000, 26000, "094 Noble", "* SOUTH MINT 228 Noble"],
        [13598, 441, 400, 446, 412, 26000, 26000, 26000, "131 Noble", "* SOUTH MINT 228 Noble"],
        [10012, 457, 405, 446, 412, 26000, 26000, 26000, "096 Noble", "* SOUTH MINT 228 Noble"],
        [9010, 459, 410, 446, 412, 26000, 26000, 26000, "199 Noble", "* SOUTH MINT 228 Noble"],
        [10649, 457, 404, 446, 412, 26000, 26000, 26000, "099 Noble", "* SOUTH MINT 228 Noble"],
        [9783, 459, 407, 446, 412, 26000, 26000, 26000, "234 Noble", "* SOUTH MINT 228 Noble"],
        [13335, 446, 398, 446, 412, 26000, 26000, 26000, "129 Noble", "* SOUTH MINT 228 Noble"],
        [10964, 457, 403, 446, 412, 26000, 26000, 26000, "102 Noble", "* SOUTH MINT 228 Noble"],
        [12762, 443, 398, 446, 412, 26000, 26000, 26000, "173 Noble", "* SOUTH MINT 228 Noble"],
        [9432, 460, 409, 446, 412, 26000, 26000, 26000, "231 Noble", "* SOUTH MINT 228 Noble"],
        [12773, 442, 398, 446, 412, 26000, 26000, 26000, "122 Noble", "* SOUTH MINT 228 Noble"],
        [3143, 453, 425, 446, 412, 26000, 26000, 26000, "007 Noble", "* SOUTH MINT 228 Noble"],
        [13087, 439, 399, 446, 412, 26000, 26000, 26000, "126 Noble", "* SOUTH MINT 228 Noble"],
        [12317, 447, 397, 446, 412, 26000, 26000, 26000, "066 Noble", "* SOUTH MINT 228 Noble"],
        [13088, 445, 397, 446, 412, 26000, 26000, 26000, "174 Noble", "* SOUTH MINT 228 Noble"],
        [12283, 454, 399, 446, 412, 26000, 26000, 26000, "116 Noble", "* SOUTH MINT 228 Noble"],
        [12615, 449, 397, 446, 412, 26000, 26000, 26000, "086 Noble", "* SOUTH MINT 228 Noble"],
        [9289, 461, 409, 446, 412, 26000, 26000, 26000, "200 Noble", "* SOUTH MINT 228 Noble"],
        [13014, 443, 397, 446, 412, 26000, 26000, 26000, "208 Noble", "* SOUTH MINT 228 Noble"],
        [17700, 454, 373, 443, 377, 26000, 26000, 26000, "298 Noble", "256 Noble"],
        [14911, 449, 389, 439, 378, 26000, 26000, 26000, "073 Noble", "091 Noble"],
        [14795, 448, 390, 439, 378, 26000, 26000, 26000, "088 Noble", "091 Noble"],
        [14902, 439, 393, 439, 378, 26000, 26000, 26000, "143 Noble", "091 Noble"],
        [14387, 447, 391, 439, 378, 26000, 26000, 26000, "140 Noble", "091 Noble"],
        [16975, 431, 391, 437, 379, 26000, 26000, 26000, "292 Noble", "075 Noble"],
        [15715, 433, 392, 438, 378, 26000, 26000, 26000, "289 Noble", "166 Noble"],
        [19946, 450, 365, 443, 377, 26000, 26000, 26000, "218 Noble", "256 Noble"],
        [13877, 452, 387, 439, 378, 26000, 26000, 26000, "071 Noble", "091 Noble"],
        [14461, 443, 393, 439, 381, 26000, 26000, 26000, "141 Noble", "155 Noble"],
        [22430, 443, 361, 438, 375, 26000, 26000, 26000, "225 Noble", "168 Noble"],
        [15093, 432, 392, 437, 379, 26000, 26000, 26000, "288 Noble", "075 Noble"],
        [13970, 444, 393, 438, 380, 26000, 26000, 26000, "135 Noble", "164 Noble"],
        [13859, 439, 394, 438, 380, 26000, 26000, 26000, "132 Noble", "164 Noble"],
        [15825, 456, 380, 443, 380, 26000, 26000, 26000, "209 Noble", "213 Noble"],
        [16255, 432, 393, 437, 379, 26000, 26000, 26000, "290 Noble", "075 Noble"],
        [13157, 448, 392, 440, 381, 26000, 26000, 26000, "127 Noble", "156 Noble"],
        [13622, 444, 394, 439, 381, 26000, 26000, 26000, "034 Noble", "155 Noble"],
        [13883, 449, 392, 442, 381, 26000, 26000, 26000, "133 Noble", "177 Noble"],
        [12888, 448, 393, 441, 380, 26000, 26000, 26000, "087 Noble", "158 Noble"],
        [14780, 432, 394, 438, 380, 26000, 26000, 26000, "244 Noble", "164 Noble"],
        [12929, 451, 391, 441, 380, 26000, 26000, 26000, "125 Noble", "158 Noble"],
        [17461, 428, 392, 436, 381, 26000, 26000, 26000, "296 Noble", "264 Noble"],
        [13427, 449, 393, 440, 381, 26000, 26000, 26000, "069 Noble", "156 Noble"],
        [13167, 454, 392, 442, 381, 26000, 26000, 26000, "068 Noble", "177 Noble"],
        [23108, 449, 358, 443, 374, 26000, 26000, 26000, "287 Noble", "163 Noble"],
        [20726, 453, 360, 443, 374, 26000, 26000, 26000, "286 Noble", "163 Noble"],
        [6940, 457, 423, 449, 414, 45333, 45333, 45334, "001 Noble", "051 Noble"],
        [10977, 456, 400, 446, 411, 26000, 26000, 26000, "103 Noble", "078 Noble"],
        [11033, 458, 402, 446, 411, 26000, 26000, 26000, "243 Noble", "078 Noble"],
        [7055, 453, 426, 447, 414, 26000, 26000, 26000, "014 Noble", "052 Noble"],
        [14183, 439, 398, 446, 411, 26000, 26000, 26000, "175 Noble", "078 Noble"],
        [10091, 460, 405, 448, 412, 26000, 26000, 26000, "238 Noble", "020 Noble"],
        [7402, 455, 425, 449, 415, 26000, 26000, 26000, "016 Noble", "019 Noble"],
        [9823, 461, 407, 448, 412, 26000, 26000, 26000, "236 Noble", "020 Noble"],
        [14026, 444, 396, 446, 411, 26000, 26000, 26000, "136 Noble", "078 Noble"],
        [6979, 452, 427, 447, 415, 26000, 26000, 26000, "013 Noble", "050 Noble"],
        [12522, 452, 397, 446, 411, 26000, 26000, 26000, "120 Noble", "078 Noble"],
        [13142, 449, 396, 446, 408, 45666, 45666, 45668, "003 Noble", "097 Noble"],
        [7204, 456, 425, 450, 413, 26000, 26000, 26000, "015 Noble", "022 Noble"],
        [14309, 436, 399, 443, 411, 26000, 26000, 26000, "139 Noble", "063 Noble"],
        [9524, 462, 408, 448, 412, 26000, 26000, 26000, "233 Noble", "020 Noble"],
        [11693, 455, 398, 450, 411, 26000, 26000, 26000, "111 Noble", "032 Noble"],
        [1865, 455, 426, 447, 414, 32666, 32666, 32668, "185 Noble", "052 Noble"],
        [10265, 460, 403, 448, 412, 26000, 26000, 26000, "279 Noble", "020 Noble"],
        [13682, 441, 396, 443, 411, 26000, 26000, 26000, "070 Noble", "063 Noble"],
        [12415, 454, 397, 449, 409, 26000, 26000, 26000, "118 Noble", "053 Noble"],
        [14298, 445, 395, 445, 408, 26000, 26000, 26000, "138 Noble", "057 Noble"],
        [6758, 457, 425, 447, 414, 26000, 26000, 26000, "227 Noble", "052 Noble"],
        [9381, 462, 406, 448, 412, 26000, 26000, 26000, "230 Noble", "020 Noble"],
        [13438, 444, 395, 444, 408, 45666, 45666, 45668, "004 Noble", "060 Noble"],
        [4207, 456, 426, 447, 414, 32666, 32666, 32668, "008 Noble", "052 Noble"],
        [12983, 449, 395, 445, 408, 26000, 26000, 26000, "067 Noble", "057 Noble"],
        [11767, 453, 396, 450, 410, 26000, 26000, 26000, "085 Noble", "025 Noble"],
        [9489, 462, 405, 450, 411, 26000, 26000, 26000, "232 Noble", "032 Noble"],
        [6649, 455, 427, 447, 415, 26000, 26000, 26000, "006 Noble", "050 Noble"],
        [13916, 441, 395, 443, 409, 26000, 26000, 26000, "035 Noble", "062 Noble"],
        [6834, 457, 426, 449, 414, 26000, 26000, 26000, "012 Noble", "051 Noble"],
        [11766, 454, 396, 449, 409, 26000, 26000, 26000, "113 Noble", "053 Noble"],
        [12349, 452, 395, 447, 408, 26000, 26000, 26000, "117 Noble", "033 Noble"],
        [14227, 437, 396, 443, 409, 26000, 26000, 26000, "137 Noble", "062 Noble"],
        [4662, 455, 428, 447, 415, 26000, 26000, 26000, "188 Noble", "050 Noble"],
        [6660, 458, 426, 450, 413, 26000, 26000, 26000, "011 Noble", "022 Noble"],
        [13539, 452, 394, 447, 408, 26000, 26000, 26000, "130 Noble", "033 Noble"],
        [6463, 458, 427, 449, 415, 26000, 26000, 26000, "010 Noble", "019 Noble"],
        [10420, 461, 400, 450, 410, 26000, 26000, 26000, "241 Noble", "025 Noble"],
        [6713, 459, 428, 449, 416, 26000, 26000, 26000, "189 Noble", "049 Noble"]
    ];

    // ------------------------------------------------------------------ guards
    if (typeof game_data === 'undefined' || !game_data.csrf) {
        alert('Run this on a Tribal Wars game page while logged in.');
        return;
    }
    if (window.__deliveryRoutesPanel) { window.__deliveryRoutesPanel.focusButton(); return; }

    const GAP_MS = Math.max(MIN_GAP_MS, REQUEST_GAP_MS);
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const fmt = (n) => Number(n).toLocaleString('en-GB');

    // ------------------------------------------------------------------ requests (never closer than GAP_MS)
    // One queue for the whole page, shared by every delivery script that is open: requests go out one at a
    // time, and each one starts at least GAP_MS after the previous one has finished.
    const limiter = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    const AFTER_STOP = 'No more requests will be sent. Refresh the page and run the script again.';
    // ANY failed request ends everything. The reason is kept on the shared queue, so every delivery script open
    // in this page stops as well, and nothing is sent again until the page is refreshed.
    function halt(reason) {
        if (!limiter.halted) limiter.halted = reason || 'A request failed.';
        const e = new Error('Stopped. ' + limiter.halted + ' ' + AFTER_STOP);
        e.halt = true;
        return e;
    }
    function gameRequest(url, options) {
        const run = async () => {
            if (limiter.halted) throw halt();
            for (let wait; (wait = limiter.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (limiter.halted) throw halt();
            let res, text;
            try {
                res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                text = res.type === 'opaqueredirect' ? '' : await res.text();
            } catch (e) {
                throw halt('Network error (' + (e && e.message ? e.message : e) + ').');
            } finally {
                limiter.last = Date.now();
            }
            if (res.type !== 'opaqueredirect' && !res.ok) throw halt('The game answered HTTP ' + res.status + '.');
            if (/bot[_-]?protect|bot_check|botprotection|captcha/i.test(text)) throw halt('Bot protection appeared.');
            return { res, text };
        };
        const result = limiter.tail.then(run);
        limiter.tail = result.catch(() => {});
        return result;
    }

    const baseFor = (villageId) => game_data.link_base_pure.replace(/village=\d+/, 'village=' + villageId);

    function routeBody(r) {
        const [, sx, sy, tx, ty, wood, clay, iron] = r;
        const p = new URLSearchParams();
        p.append('start_x', sx);
        p.append('start_y', sy);
        p.append('start_input_target', sx + '|' + sy);
        p.append('target_x', tx);
        p.append('target_y', ty);
        p.append('target_input_target', tx + '|' + ty);
        p.append('resources[wood]', wood);
        p.append('resources[stone]', clay);
        p.append('resources[iron]', iron);
        for (let d = 1; d <= 7; d++) p.append('days[' + d + ']', 1);
        if (RECURRING) p.append('is_recurring', 1);
        p.append('time', ROUTE_TIME);
        if (ARRIVAL_TIME) p.append('is_arrival_time', 1);
        p.append('h', game_data.csrf);
        return p.toString();
    }

    // One POST = one route. The redirect that follows a successful POST is not followed, so each route costs
    // exactly one request - and a redirect cannot be looked into, so "sent" is not proof the route exists.
    // Use "Check result" to confirm. (deliveryPlanner.js confirms each route itself.)
    async function postRoute(r) {
        const url = baseFor(r[0]) + 'am_market&trading_routes&action=new&mode=market';
        const { res, text } = await gameRequest(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: routeBody(r),
            redirect: 'manual',
        });
        if (res.type === 'opaqueredirect') return { ok: true, note: 'sent' };
        const doc = new DOMParser().parseFromString(text, 'text/html');
        const err = doc.querySelector('.error_box');
        if (err) throw halt('The game refused ' + r[8] + ' -> ' + r[9] + ': "' + err.textContent.trim().replace(/\s+/g, ' ') + '"');
        if (!doc.querySelector('form[name="market"]')) throw halt('An unexpected page came back while creating ' + r[8] + ' -> ' + r[9] + ' (logged out?).');
        const listed = parseTradingRoutes(doc).some((x) => x.key === keyOf(r));
        return { ok: true, note: listed ? 'created' : 'sent' };
    }

    // ------------------------------------------------------------------ reading existing routes
    const keyOf = (r) => r[1] + '|' + r[2] + '>' + r[3] + '|' + r[4];

    function parseTradingRoutes(doc) {
        const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;
        const coordOf = (cell) => {
            const m = [...cell.textContent.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            return m ? m[1] + '|' + m[2] : '';
        };
        const res = (cell, type) => {
            const icon = cell.querySelector('.icon.header.' + type);
            return icon ? toInt(icon.parentElement.textContent) : 0;
        };
        return Array.from(doc.querySelectorAll('input[name="trading_routes[]"]')).map((cb) => {
            const c = cb.closest('tr').cells;
            return {
                routeId: toInt(cb.value),
                key: coordOf(c[1]) + '>' + coordOf(c[2]),
                wood: res(c[3], 'wood'), clay: res(c[3], 'stone'), iron: res(c[3], 'iron'),
            };
        });
    }

    async function fetchExistingRoutes() {
        const { text } = await gameRequest(game_data.link_base_pure + 'am_market&group=0');
        const doc = new DOMParser().parseFromString(text, 'text/html');
        if (!doc.querySelector('form[name="market"]')) throw halt('The Market Manager page did not come back (logged out, or Account Manager not active).');
        return parseTradingRoutes(doc);
    }

    // ------------------------------------------------------------------ panel
    const panel = document.createElement('div');
    panel.id = 'dlv_panel';
    panel.style.cssText = 'position:fixed;top:60px;right:20px;width:430px;z-index:99999;background:#f4e4bc;border:2px solid #7d510f;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.45);font:13px Verdana,Arial,sans-serif;color:#3e2b0d';
    panel.innerHTML =
        '<div style="background:#c1a264;padding:7px 10px;font-weight:bold;display:flex;justify-content:space-between;align-items:center;border-radius:4px 4px 0 0">' +
        '<span>Delivery routes</span><a href="#" id="dlv_close" style="color:#3e2b0d;text-decoration:none;font-size:16px">&times;</a></div>' +
        '<div style="padding:10px">' +
        '<div id="dlv_status" style="margin-bottom:8px">Reading existing routes&hellip;</div>' +
        '<div style="background:#fff8e6;border:1px solid #c1a264;height:10px;border-radius:5px;overflow:hidden;margin-bottom:8px"><div id="dlv_bar" style="height:100%;width:0;background:#6c9b2d"></div></div>' +
        '<div id="dlv_next" style="margin-bottom:8px;min-height:34px"></div>' +
        '<input type="button" class="btn" id="dlv_go" value="Create next route" disabled> ' +
        '<input type="button" class="btn" id="dlv_check" value="Check result" disabled>' +
        '<div style="margin-top:6px;font-size:11px;color:#6b5a3a">One route per click. Hold Enter to keep going. At least ' + GAP_MS + ' ms between requests.</div>' +
        '<div id="dlv_log" style="margin-top:8px;max-height:150px;overflow:auto;font-size:11px;font-family:Consolas,monospace;background:#fff8e6;border:1px solid #c1a264;padding:4px"></div>' +
        '</div>';
    document.body.appendChild(panel);
    const $ = (id) => panel.querySelector('#' + id);
    const btn = $('dlv_go'), checkBtn = $('dlv_check');
    const log = (msg, bad) => {
        const line = document.createElement('div');
        line.textContent = msg;
        if (bad) line.style.color = '#b00000';
        $('dlv_log').prepend(line);
    };

    let queue = [], created = 0, failed = [], skipped = 0, busy = false, stopped = false, total = 0;

    function render() {
        const done = created + failed.length;
        $('dlv_bar').style.width = (total ? Math.round((100 * done) / total) : 100) + '%';
        $('dlv_status').textContent = created + ' created, ' + failed.length + ' failed, ' + queue.length + ' to go' + (skipped ? ' (' + skipped + ' already existed)' : '');
        if (queue.length) {
            const r = queue[0];
            $('dlv_next').innerHTML = 'Next: <b></b> &rarr; <b></b><br>' + fmt(r[5]) + ' wood, ' + fmt(r[6]) + ' clay, ' + fmt(r[7]) + ' iron';
            const b = $('dlv_next').querySelectorAll('b');
            b[0].textContent = r[8] + ' (' + r[1] + '|' + r[2] + ')';
            b[1].textContent = r[9] + ' (' + r[3] + '|' + r[4] + ')';
        } else {
            $('dlv_next').textContent = total ? 'All routes in the plan have been sent. Use "Check result" to confirm.' : '';
        }
        btn.disabled = busy || stopped || !queue.length || !!limiter.halted;
        checkBtn.disabled = busy || !!limiter.halted;
    }

    async function createNext() {
        if (busy || stopped || !queue.length) return;
        busy = true; render();
        const r = queue[0];
        let out;
        try { out = await postRoute(r); } catch (e) { out = { ok: false, fatal: true, note: e.halt ? e.message : halt('Unexpected error (' + e.message + ').').message }; }
        if (out.ok) {
            created++; queue.shift();
            log(r[8] + ' -> ' + r[9] + ': ' + out.note);
        } else if (out.fatal) {
            stopped = true;
            log('STOPPED at ' + r[8] + ' -> ' + r[9] + ': ' + out.note, true);
            if (window.UI && UI.ErrorMessage) UI.ErrorMessage(out.note, 6000);
        } else {
            failed.push(r); queue.shift();
            log(r[8] + ' -> ' + r[9] + ' FAILED: ' + out.note, true);
        }
        await sleep(GAP_MS);
        busy = false; render();
        if (!btn.disabled) btn.focus();
        if (!queue.length && !stopped && window.UI && UI.SuccessMessage) UI.SuccessMessage('All routes sent: ' + created + ' created, ' + failed.length + ' failed', 5000);
    }

    async function checkResult() {
        if (busy) return;
        busy = true; render();
        try {
            const existing = await fetchExistingRoutes();
            const have = new Set(existing.map((x) => x.key));
            const missing = ROUTES.filter((r) => !have.has(keyOf(r)));
            log('Check: ' + have.size + ' routes exist in total, ' + (ROUTES.length - missing.length) + ' of ' + ROUTES.length + ' plan routes are there' + (missing.length ? ', ' + missing.length + ' missing' : ''), missing.length > 0);
            if (missing.length) {
                queue = missing; failed = []; total = created + missing.length;
                stopped = existing.length + missing.length > MAX_ROUTES;
                log(stopped ? 'Creating the missing routes would go over the limit of ' + MAX_ROUTES + '. Delete the routes that are not in the plan first.' : 'The missing routes are queued again.', stopped);
            }
        } catch (e) { log(e.message, true); }
        busy = false; render();
        if (!btn.disabled) btn.focus();
    }

    btn.addEventListener('click', createNext);
    checkBtn.addEventListener('click', checkResult);
    // Enter creates a route only while the "Create next route" button itself has the focus.
    const onKey = (e) => {
        if (e.key !== 'Enter' || e.target !== btn) return;
        e.preventDefault();
        if (!btn.disabled) btn.click();
    };
    window.addEventListener('keydown', onKey);
    $('dlv_close').addEventListener('click', (e) => {
        e.preventDefault();
        stopped = true;
        window.removeEventListener('keydown', onKey);
        panel.remove();
        delete window.__deliveryRoutesPanel;
    });
    window.__deliveryRoutesPanel = { focusButton: () => btn.focus() };

    // ------------------------------------------------------------------ start
    (async function init() {
        try {
            const existing = await fetchExistingRoutes();
            const byKey = new Map(existing.map((x) => [x.key, x]));
            const planKeys = new Set(ROUTES.map(keyOf));
            let different = 0;
            for (const r of ROUTES) {
                const have = byKey.get(keyOf(r));
                if (!have) { queue.push(r); continue; }
                skipped++;
                if (have.wood !== r[5] || have.clay !== r[6] || have.iron !== r[7]) {
                    different++;
                    log(r[8] + ' -> ' + r[9] + ' exists with other amounts (' + fmt(have.wood) + '/' + fmt(have.clay) + '/' + fmt(have.iron) + '), left as it is', true);
                }
            }
            const others = existing.filter((x) => !planKeys.has(x.key)).length;
            total = queue.length;
            log(existing.length + ' routes exist now: ' + skipped + ' from this plan' + (different ? ' (' + different + ' with other amounts)' : '') + ', ' + others + ' not in the plan. ' + queue.length + ' to create.');
            if (others > 0) log(others + ' existing routes are not part of this plan and will keep running. Delete them first if they belong to an old layout.', true);
            if (existing.length + queue.length > MAX_ROUTES) {
                stopped = true;
                log('Creating ' + queue.length + ' more would make ' + (existing.length + queue.length) + ' routes, over the limit of ' + MAX_ROUTES + '. Delete the ' + others + ' routes that are not in the plan, then run this again.', true);
            }
        } catch (e) {
            stopped = true;
            log(e.message, true);
        }
        render();
        if (!btn.disabled) btn.focus();
        if (AUTO) while (queue.length && !stopped) await createNext();
    })();
})();
