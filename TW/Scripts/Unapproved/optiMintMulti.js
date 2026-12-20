/*
 * Opti Mint Routes - multi mint (patched copy of optiMint2.js by secundum)
 *
 * Changes from optiMint2.js:
 *   - Several mint villages, each fed by its own village group (one row per mint). A village in more than one of
 *     the chosen groups feeds the nearest of their mints. Mint villages never send.
 *   - "Send direct to the mint only" setting: no relays through villages nearer the mint.
 *   - Fix: a village with merchants already on a route (going or coming back) was skipped on that route entirely,
 *     because the in-transit sum added the whole transport record instead of its merchant count.
 *   - Fix: the merchant travel time was read as a whole number (3.75 became 3).
 *   - Fix: numbers with thousand separators (warehouse capacity "400.000") were read as 400, so the warehouse
 *     reserve and overflow protection had almost no effect.
 *   - Transports are read for all villages (group 0), and your selected group is put back afterwards.
 * Still sends in coin ratio 28:30:25 only.
 */

// Whole number from game text such as "400.000", "1.234.567" or "235": every non-digit is dropped.
function toInt(t) {
    return parseInt(String(t).replace(/\D/g, ""), 10) || 0;
}

function getDataProduction(groupId) {
    return new Promise((e, t) => {
            let n = game_data.link_base_pure + `overview_villages&mode=prod&group=${groupId}`
                , o = httpGet(n);
            const a = (new DOMParser).parseFromString(o, "text/html");
            let r = [];
            if ($(a).find(".paged-nav-item").parent().find("select").length > 0)
                Array.from($(a).find(".paged-nav-item").parent().find("select").find("option")).forEach(function (e) {
                    r.push(e.value)
                }),
                    r.pop();
            else if (a.getElementsByClassName("paged-nav-item").length > 0) {
                let e = 0;
                Array.from(a.getElementsByClassName("paged-nav-item")).forEach(function (t) {
                    let n = t.href;
                    n = n.split("page=")[0] + "page=" + e,
                        e++,
                        r.push(n)
                })
            } else
                r.push(n);
            r = r.reverse();
            let s = []
                , l = new Map;
            !function n(o) {
                let a;
                a = o.length > 0 ? o.pop() : "stop",
                    console.log(a);
                let i = (new Date).getTime();
                o.length >= 0 && "stop" != a ? $.ajax({
                    url: a,
                    method: "get",
                    success: e => {
                        const t = (new DOMParser).parseFromString(e, "text/html");
                        if ("desktop" == game_data.device) {
                            let e = Array.from($(t).find(".row_a, .row_b"));
                            for (let t = 0; t < e.length; t++) {
                                let n = e[t].getElementsByClassName("quickedit-vn")[0].innerText
                                    ,
                                    o = e[t].getElementsByClassName("quickedit-vn")[0].innerText.match(/[0-9]{3}\|[0-9]{3}/)[0]
                                    , a = e[t].getElementsByClassName("quickedit-vn")[0].getAttribute("data-id")
                                    , r = toInt(e[t].getElementsByClassName("wood")[0].innerText)
                                    , i = toInt(e[t].getElementsByClassName("stone")[0].innerText)
                                    , d = toInt(e[t].getElementsByClassName("iron")[0].innerText)
                                    , c = toInt(e[t].querySelector("a[href*='market']").innerText.split("/")[0])
                                    , m = toInt(e[t].querySelector("a[href*='market']").innerText.split("/")[1])
                                    , u = toInt(e[t].children[4].innerText)
                                    , g = toInt(e[t].children[2].innerText)
                                    ,
                                    p = toInt(e[t].children[6].innerText.split("/")[0]) / toInt(e[t].children[6].innerText.split("/")[1])
                                    , h = {
                                        coord: o,
                                        id: a,
                                        wood: r,
                                        stone: i,
                                        iron: d,
                                        name: n,
                                        merchants: c,
                                        merchants_total: m,
                                        capacity: u,
                                        points: g,
                                        result_wood:r,
                                        result_stone:i,
                                        result_iron:d,
                                    };
                                s.push(h),
                                    l.set(o, p)
                            }
                        } else {
                            let e = Array.from($(t).find("#production_table").find(".nowrap"));
                            for (let t = 0; t < e.length; t++) {
                                let n = e[t].previousElementSibling.children[0].innerText.trim()
                                    , o = e[t].previousElementSibling.children[0].innerText.match(/\d+\|\d+/)[0]
                                    ,
                                    a = e[t].previousElementSibling.getElementsByClassName("quickedit-vn")[0].getAttribute("data-id")
                                    , r = toInt(e[t].getElementsByClassName("mwood")[0].innerText)
                                    , i = toInt(e[t].getElementsByClassName("mstone")[0].innerText)
                                    , d = toInt(e[t].getElementsByClassName("miron")[0].innerText)
                                    , c = toInt(e[t].querySelector("a[href*='market']").innerText)
                                    , m = 500
                                    , u = toInt(e[t].getElementsByClassName("ressources")[0].parentElement.innerText)
                                    , g = toInt(e[t].previousElementSibling.children[1].innerText)
                                    ,
                                    p = parseInt(e[t].getElementsByClassName("population")[0].parentElement.innerText.split("/")[0]) / parseInt(e[t].getElementsByClassName("population")[0].parentElement.innerText.split("/")[1])
                                    , h = {
                                        coord: o,
                                        id: a,
                                        wood: r,
                                        stone: i,
                                        iron: d,
                                        name: n,
                                        merchants: c,
                                        merchants_total: m,
                                        capacity: u,
                                        points: g,
                                        result_wood:r,
                                        result_stone:i,
                                        result_iron:d,
                                    };
                                s.push(h),
                                    l.set(o, p)
                            }
                        }
                        let a = (new Date).getTime() - i;
                        console.log("wait: " + a),
                            window.setTimeout(function () {
                                n(r),
                                    UI.SuccessMessage("get production page: " + o.length)
                            }, 200 - a)
                    }
                    ,
                    error: e => {
                        t(e)
                    }
                }) : (console.log("list_production: herererre", s),
                    UI.SuccessMessage("done"),
                    e({
                        list_production: s,
                        map_farm_usage: l
                    }))
            }(r)
        }
    )
}

function getDataIncoming(groupId) {
    return new Promise((e, t) => {
            let n = game_data.link_base_pure + `overview_villages&mode=trader&type=all&group=${groupId}`
                , o = httpGet(n);
            const a = (new DOMParser).parseFromString(o, "text/html");
            let r = [];
            if ($(a).find(".paged-nav-item").parent().find("select").length > 0)
                Array.from($(a).find(".paged-nav-item").parent().find("select").find("option")).forEach(function (e) {
                    r.push(e.value)
                }),
                    r.pop();
            else if (a.getElementsByClassName("paged-nav-item").length > 0) {
                let e = 0;
                Array.from(a.getElementsByClassName("paged-nav-item")).forEach(function (t) {
                    let n = t.href;
                    n = n.split("page=")[0] + "page=" + e,
                        e++,
                        r.push(n)
                })
            } else
                r.push(n);
            r = r.reverse();
            let s = new Map;
            !function n(o) {
                let a;
                a = o.length > 0 ? o.pop() : "stop",
                    console.log(a);
                let l = (new Date).getTime();
                o.length >= 0 && "stop" != a ? $.ajax({
                    url: a,
                    method: "get",
                    success: e => {
                        const t = (new DOMParser).parseFromString(e, "text/html");
                        let a = Array.from($(t).find(".row_a, .row_b"));
                        // A few raw rows (and the header) for the debug report: the layout of this page was never checked.
                        if (omTransportSample.length < 5) {
                            const head = t.querySelector("tr th") ? t.querySelector("tr th").parentNode : null;
                            if (head && !omTransportSample.length) omTransportSample.push("HEADER " + head.outerHTML.replace(/\s+/g, " ").slice(0, 1500));
                            a.slice(0, 5 - omTransportSample.length).forEach(row => omTransportSample.push(row.outerHTML.replace(/\s+/g, " ").slice(0, 1500)));
                        }
                        for (let e = 0; e < a.length; e++) {
                            const parsed = parseTransportRow(a[e]);
                            if (!parsed) continue;
                            const t = parsed.dest, l = parsed.entry;   // stored by destination coord
                            if (s.has(t)) {
                                let e = s.get(t);
                                e.push(l);
                                s.set(t, e);
                            } else {
                                s.set(t, []);
                                let e = s.get(t);
                                e.push(l);
                                s.set(t, e);
                            }
                        }
                        let i = (new Date).getTime() - l;
                        console.log("wait: " + i),
                            window.setTimeout(function () {
                                n(r),
                                    UI.SuccessMessage("get incoming page: " + o.length)
                            }, 200 - i)
                    }
                    ,
                    error: e => {
                        t(e)
                    }
                }) : (UI.SuccessMessage("done"),
                    e(s))
            }(r)
        }
    )
}

// One row of the transports overview -> {dest, entry: {scoord, wood, stone, iron, merchants}}, or null.
// The layout of this page was never checked, so no fixed cell numbers: origin and destination are the first two coords
// in the row, and the merchants are worked out from the resources. (optiMint2 read merchants from the 8th cell; if that
// is the arrival time, "18:12:34" would count as 181,234 merchants and the village would be skipped.)
function parseTransportRow(row) {
    const coords = row.textContent.match(/\d{1,3}\|\d{1,3}/g) || [];
    if (coords.length < 2) return null;
    const wood = resAfterIcon(row, "wood"), stone = resAfterIcon(row, "stone"), iron = resAfterIcon(row, "iron");
    return {dest: coords[1], entry: {scoord: coords[0], wood, stone, iron, merchants: Math.ceil((wood + stone + iron) / 1000)}};
}

// The amount next to a resource icon in a transports row: the first number after the icon, whether the icons share
// one cell ("12.000 13.000 5.000") or each has its own. 0 when the row has no such icon.
function resAfterIcon(row, type) {
    const icon = row.querySelector("." + type);
    if (!icon) return 0;
    const own = icon.textContent.match(/\d[\d.,]*/);   // the amount inside the element itself: <span class="wood">12.000</span>
    if (own) return toInt(own[0]);
    // The text after the icon up to the next resource icon. Thousands come as 26<span class="grey">.</span>313,
    // so the pieces are joined before the number is read.
    let after = "";
    for (let n = icon.nextSibling; n; n = n.nextSibling) {
        if (n.nodeType === 1 && n.classList && (n.classList.contains("wood") || n.classList.contains("stone") || n.classList.contains("iron"))) break;
        after += n.textContent || "";
    }
    const next = after.match(/\d[\d.,]*/);
    if (next) return toInt(next[0]);
    const m = (icon.parentNode ? icon.parentNode.textContent : "").match(/\d[\d.,]*/);
    return m ? toInt(m[0]) : 0;
}

function httpGet(e) {
    var t = new XMLHttpRequest;
    return t.open("GET", e, !1),
        t.send(null),
        t.responseText
}

function extractSingleCoord(text, n) {
    try {
        return text.match(/[0-9]{3}\|[0-9]{3}/)[n]
    } catch (e) {
        return text;
    }
}

// Constants
var travelTimePerUnit = 3.75;
// in minutes
var tradersSendingFrequency = 20;
// in minutes

let whReserve = 5;
let overflowProtection = 0;

// Function to calculate the distance between two coordinates
function calculateDistance(coord1, coord2) {
    const [x1, y1] = coord1.split('|').map(Number);
    const [x2, y2] = coord2.split('|').map(Number);
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
}

// Function to Calculate the average planned throughput
function averagePlannedThroughput(villagesData, allRoutes) {
    calcPlannedResPerH(villagesData, allRoutes)
    const sumThroughputValues = villagesData.reduce((sum, village) => sum + village.acutalResPErH, 0);
    //console.log("Average Throughput to per Hour: " + Math.round(averageThroughput));
    return sumThroughputValues / villagesData.length - 1;
}

// Function to calculate the average throughput per hour for 1 trader on a route
function calculateAverageThroughputPerHourPerTrader(distance) {
    const timeRequired = Math.ceil(distance * travelTimePerUnit / tradersSendingFrequency) * tradersSendingFrequency;
    return Math.floor(60 / timeRequired * 1000);
}

var villMap = new Map();

function recalcRoutes(village) {
    const resPH = village.routes.reduce((sum, route) => sum + route.merchants * route.resPerH, 0);
    village.plannedResPerH = resPH
    village.acutalResPErH = village.plannedResPerH - village.receivedResPerH;
}


function calcPlannedResPerH(villages, allRoutes) {
    villages.forEach(village => {
            recalcRoutes(village);
        }
    );
}

// Function to generate all possible routes from one village to another
function generateRoutes(villages, centralVillage) {
    const routes = [];

    villages.forEach(sourceVillage => {
            // Initialize if not present
            // Initialize an empty array for routes from this village
            sourceVillage.routes = [];
            // Add resPerH to destination village as receivedResPerH
            sourceVillage.receivedResPerH = 0;
            sourceVillage.plannedResPerH = 0;
            sourceVillage.acutalResPErH = 0;
            sourceVillage.improvementPossible = true;
            //sourceVillage.merchants = 235;
            //for testing
            villages.forEach(destinationVillage => {
                    // Check if the destination is closer than the source
                    let route;
                    if (sourceVillage.distanceToCentral > destinationVillage.distanceToCentral) {
                        const sDistance = calculateDistance(sourceVillage.coord, destinationVillage.coord);
                        const cDistance = calculateDistance(destinationVillage.coord, centralVillage.coord);
                        const resPH = calculateAverageThroughputPerHourPerTrader(sDistance);

                        // Create a route object
                        route = {
                            source: sourceVillage.id,
                            destination: destinationVillage.id,
                            sDistance: sDistance,
                            // Rename distance to sDistance
                            cDistance: cDistance,
                            resPerH: resPH,
                            merchants: 0,
                            distance: sDistance,
                            // Initialize plannedTraders
                            dcoord: destinationVillage.coord,
                            scoord: sourceVillage.coord,
                            launchMerchants: 0,
                        };

                        // Add route to the routes list of the source village
                        sourceVillage.routes.push(route);

                        // Push the route to the global routes array
                        routes.push(route);
                        // Add the resPerH of the direct route to the village as originalResPerH, also allocate all initial traders
                        if (route.destination === centralVillage.id) {
                            sourceVillage.directRoute = route;
                            sourceVillage.originalResPerH = route.resPerH;
                            route.merchants = sourceVillage.merchants_total;
                        }
                    }
                }
            );

        }
    );

    return routes;
}

function allocateTraders(villages, centralVillage, allRoutes) {
    centralVillage.improvementPossible = false;
    const maxIterations = 1000000;
    // You can adjust this based on your needs
    let iteration = 0;
    let improvementPossible = true;

    while (improvementPossible && iteration < maxIterations) {
        console.group("Iteration " + (iteration + 1));
        // Calculate average throughput
        const averageThroughput = averagePlannedThroughput(villages, allRoutes);
        let slowVillages = villages.filter((village) => {
                return village.id !== centralVillage.id && village.acutalResPErH < averageThroughput && village.directRoute.merchants > 0 && village.improvementPossible == true;
            }
        ).sort((a, b) => a.acutalResPErH - b.acutalResPErH);
        let nextSlowestResPerH = averageThroughput;
        if (slowVillages.length == 0) {
            improvementPossible = false;
            break;
        } else if (slowVillages.length > 1) {
            nextSlowestResPerH = Math.min(slowVillages[1].acutalResPErH, averageThroughput)
        }
        // Filter routes with a destination village that has a better acutalResPErH and sort it by that value
        let slowVillage = slowVillages[0];
        console.log("Slowest = " + Math.abs(slowVillage.acutalResPErH) + " -next-> " + Math.abs(nextSlowestResPerH));
        let betterRoutes = slowVillage.routes.filter(route => {
            return (route.destination !== centralVillage.id && villMap.get(route.destination).acutalResPErH > averageThroughput && route.resPerH > slowVillage.originalResPerH)
        }).sort((r1, r2) => {
                return r1.sDistance + r1.cDistance - r2.sDistance - r2.cDistance;
            }
        )

        if (betterRoutes.length) {
            let firstBestRoute = betterRoutes[0];
            let toleranceDistance = Math.ceil((firstBestRoute.sDistance + firstBestRoute.cDistance) * 10) / 10 + 2
            firstBestRoute = betterRoutes.filter(r => r.sDistance + r.cDistance <= toleranceDistance).sort((r1, r2) => r2.resPerH - r1.resPerH)[0];
            //firstBestRoute = betterRoutes.filter(r=>r.sDistance + r.cDistance <= toleranceDistance).sort((r1,r2)=>villMap.get(r2.destination).acutalResPErH - villMap.get(r1.destination).acutalResPErH )[0];

            let amountTraders = Math.min(Math.ceil((nextSlowestResPerH - slowVillage.acutalResPErH) / slowVillage.resPerHToCentral),Math.floor((villMap.get(firstBestRoute.destination).acutalResPErH-averageThroughput)/firstBestRoute.resPerH));
            amountTraders = amountTraders == 0 ? 5 : amountTraders;
            let improvement = Math.abs(firstBestRoute.resPerH * amountTraders - amountTraders * slowVillage.originalResPerH);
            let worsening = Math.abs(villMap.get(firstBestRoute.destination).acutalResPErH - firstBestRoute.resPerH * amountTraders);
            console.log(slowVillage.coord + " -> " + firstBestRoute.dcoord);
            console.log("Improvement = " + improvement + "   Worsening = " + worsening + "(" + -firstBestRoute.resPerH * amountTraders + ")");

            amountTraders = Math.min(amountTraders, slowVillage.directRoute.merchants);
            slowVillage.directRoute.merchants -= amountTraders;
            firstBestRoute.merchants += amountTraders;
            villages.filter(v => v.id == firstBestRoute.destination).forEach(v => v.receivedResPerH += amountTraders * firstBestRoute.resPerH);
        } else {
            slowVillage.improvementPossible = false
        }

        iteration++;
        console.groupEnd();
    }
    ;
}

var omSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var directOnly = false;      // "send direct to the mint only": no relays through nearer villages
var mintIdSet = new Set();   // ids of all mint villages of the current run
var omUnassigned = [];       // villages in none of the chosen groups (shown in the "not sent" list)
var omLastRun = null;
var omTransportSample = [];  // raw rows of the transports page, for the debug report        // what the last run read and decided, for the debug report

let beforeMap = new Map;
let afterMap = new Map;
let bCluster = [];
let aCluster = [];

// rows: [{coord: "xxx|yyy", groupId: number}], one per mint village and the group that feeds it.
async function start(rows) {
    villMap = new Map();
    beforeMap = new Map();
    afterMap = new Map();
    let all, transport;
    const memberOf = new Map();   // group id -> coords of its villages
    try {
        // Every village (data for the mints and all senders), then which villages are in each chosen group.
        all = await getDataProduction(0);
        for (const g of new Set(rows.map(r => r.groupId))) {
            if (g === 0) { memberOf.set(0, new Set(all.list_production.map(v => v.coord))); continue; }
            await omSleep(250);
            const gd = await getDataProduction(g);
            memberOf.set(g, new Set(gd.list_production.map(v => v.coord)));
        }
        // Transports of all villages: what is already on the road counts against each route.
        await omSleep(250);
        omTransportSample = [];
        transport = await getDataIncoming(0);
        // Reading with a group filter changes the group selected in the game: put yours back.
        if (game_data.group_id != null && rows.some(r => String(r.groupId) !== String(game_data.group_id))) {
            await omSleep(250);
            httpGet(game_data.link_base_pure + "overview_villages&mode=prod&group=" + game_data.group_id);
        }
    } catch (e) {
        UI.ErrorMessage("Reading your villages failed: " + (e && e.statusText ? e.statusText : e));
        return;
    }

    const byCoord = new Map(all.list_production.map(v => [v.coord, v]));
    const mints = [];
    for (const r of rows) {
        const m = byCoord.get(r.coord);
        if (!m) { UI.ErrorMessage("Mint village " + r.coord + " is not one of your villages"); return; }
        mints.push(m);
    }
    mintIdSet = new Set(mints.map(m => m.id));

    // Each village feeds one mint: the nearest of the mints whose group it is in. Mint villages never send.
    const clusters = mints.map(m => [m]);
    omUnassigned = [];
    for (const v of all.list_production) {
        if (mintIdSet.has(v.id)) continue;
        let best = -1, bestD = Infinity;
        rows.forEach((r, k) => {
            if (!memberOf.get(r.groupId).has(v.coord)) return;
            const d = calculateDistance(v.coord, mints[k].coord);
            if (d < bestD) { bestD = d; best = k; }
        });
        if (best >= 0) clusters[best].push(v);
        else { v.notSent = "not in any of the chosen groups"; v.sentUnits = 0; omUnassigned.push(v); }
    }

    let allRoutes = [], villagesData = [];
    clusters.forEach((vs, k) => {
        const mint = mints[k];
        console.group("Mint " + mint.coord + ": " + (vs.length - 1) + " villages");
        vs.forEach(v => {
            v.distanceToCentral = calculateDistance(v.coord, mint.coord);
            v.resPerHToCentral = calculateAverageThroughputPerHourPerTrader(v.distanceToCentral);
            v.mintCoord = mint.coord;
            villMap.set(v.id, v);
        });
        allRoutes = allRoutes.concat(calc(mint, vs));
        villagesData = villagesData.concat(vs);
        console.groupEnd();
    });
    if (villagesData.length <= mints.length) { UI.ErrorMessage("The chosen groups have no villages apart from the mints"); return; }

    bCluster = kMeansClusteringWithStatsForMap(beforeMap, 2);
    aCluster = kMeansClusteringWithStatsForMap(afterMap, 2);
    console.log("Clusters:", aCluster);

    drawRoutes(allRoutes, mintIdSet, villagesData);
    let e = generateLaunchList(villagesData, allRoutes, transport);
    omLastRun = {rows, memberOf, transport, villagesData, launches: e, total: all.list_production.length};
    omSendLog = [];
    omSendStopped = false;
    await createTable(e, null, villagesData, null);
}

// Routes for one mint and the villages that feed it.
function calc(centralVillage, villagesData) {
    // Generate all possible routes
    let allRoutes = generateRoutes(villagesData, centralVillage);

    const before = averagePlannedThroughput(villagesData, allRoutes);
    villagesData.forEach(village => {
        beforeMap.set(village.coord, village.acutalResPErH);
    });

    // Move merchants from the direct route onto relays through nearer villages, unless "direct only" is set.
    if (!directOnly) allocateTraders(villagesData, centralVillage, allRoutes);

    const after = averagePlannedThroughput(villagesData, allRoutes);
    villagesData.forEach(village => {
        afterMap.set(village.coord, village.acutalResPErH);
    });

    console.log(allRoutes.filter(r => r.merchants > 0));
    console.log("Average throughput before: " + before + ", after: " + after);
    return allRoutes;
}

function kMeansClusteringWithStatsForMap(inputMap, k) {
    // Extract values from the map
    var values = Array.from(inputMap.values());

    // Sort the values in ascending order
    values.sort(function (a, b) {
        return a - b;
    });

    // Initialize clusters with the first k values
    var clusters = values.slice(0, k).map(function (value) {
        return [value];
    });

    // Assign each remaining value to the cluster with the closest mean
    for (var i = k; i < values.length; i++) {
        var value = values[i];
        var closestClusterIndex = findClosestClusterIndex(value, clusters);
        clusters[closestClusterIndex].push(value);
    }

    // Calculate statistics for each cluster
    var clusterObjects = clusters.map(function (cluster, index) {
        return {
            keys: [],
            values: cluster,
            stats: {
                average: calculateMean(cluster),
                min: Math.min(...cluster),
                max: Math.max(...cluster)
            },
            index: index // Add cluster index for identification
        };
    });

    // Map keys to corresponding clusters and add stats
    inputMap.forEach(function (value, key) {
        var clusterIndex = findClosestClusterIndex(value, clusters);
        clusterObjects[clusterIndex].keys.push(key);
        //clusterObjects[clusterIndex].values.push(value);
    });

    return clusterObjects;
}

function findClosestClusterIndex(value, clusters) {
    var minDistance = Number.MAX_SAFE_INTEGER;
    var closestIndex = 0;

    for (var i = 0; i < clusters.length; i++) {
        var clusterMean = calculateMean(clusters[i]);
        var distance = Math.abs(value - clusterMean);

        if (distance < minDistance) {
            minDistance = distance;
            closestIndex = i;
        }
    }

    return closestIndex;
}

function calculateMean(array) {
    return array.reduce(function (sum, value) {
        return sum + value;
        }, 0) / array.length;
}

const RGB_Linear_Shade = (p, c) => {
    var i = parseInt, r = Math.round, [a, b, c, d] = c.split(","), P = p < 0, t = P ? 0 : 255 * p,
        P = P ? 1 + p : 1 - p;
    return "rgb" + (d ? "a(" : "(") + r(i(a[3] == "a" ? a.slice(5) : a.slice(4)) * P + t) + "," + r(i(b) * P + t) + "," + r(i(c) * P + t) + (d ? "," + d : ")");
}

var textColor = "#ffffff"
if ("undefined" != typeof TWMap)
    var ogSpawnSector = TWMap.mapHandler.spawnSector;

function drawRoutes(routes, mintIds, villagesData) {

    if("undefined" == typeof TWMap) {return 0;}
    routes = routes.filter(r => r.merchants > 0);
    $.getScript("https://shinko-to-kuma.com/scripts/mapSdk.js").done(function () {
        routes.forEach(r => {
            let color = !mintIds.has(r.destination) ? '#FF0000' : '#00FF00'
            console.log('draw')
            const [sx, sy] = r.scoord.split('|');
            const [dx, dy] = r.dcoord.split('|');
            MapSdk.lines.push({
                x1: sx,
                y1: sy,
                x2: dx,
                y2: dy,
                styling: {
                    main: {
                        "strokeStyle": color,
                        "lineWidth": 2
                    },
                    mini: {
                        "strokeStyle": color,
                        "lineWidth": 2
                    }
                },
                drawOnMini: true,
                drawOnMap: true,
            });
        }
        );
        MapSdk.mapOverlay.reload();
        if ("undefined" != typeof TWMap)
            ogSpawnSector = TWMap.mapHandler.spawnSector;
        if ("undefined" != typeof TWMap) {
            console.log("map page"),
                document.getElementById("map_container").remove(),
                TWMap.mapHandler.spawnSector = ogSpawnSector;
            addInfoOnMap(villagesData)
            TWMap.init()
        }

    });

}

function addInfoOnMap(villages) {
    let actualRess = villages.map((i) => i.acutalResPErH).filter(v => v > 0);
    const max = Math.max(...actualRess);
    const min = Math.min(...actualRess);
    //const average = actualRess.reduce((pv, cv) => pv + cv, 0)/actualRess.length;
    const average = actualRess[actualRess.length / 2];

    let e = new Map;
    villages.forEach(village => {
        e.set(village.id + "", {
            label_cluster: 0,
            villageId: village.id + "",
            total_resources_get: village.plannedResPerH,
            total_resources_send: village.receivedResPerH,
            p: village.acutalResPErH <= average ? 0.8 : 0.2,
        });
    }
    )
    let n = !0;
    TWMap.mapHandler.spawnSector = function (o, a) {
        ogSpawnSector.call(TWMap.mapHandler, o, a),
            console.log("spawn area map"),
        1 == n && (n = !1,
            window.setTimeout(() => {
                let o = TWMap.map._visibleSectors;
                Object.keys(o).forEach(n => {
                    let a = o[n]._elements;
                    Object.keys(a).forEach(n => {
                        let o = a[n].id.match(/\d+/);
                        if (null != o && e.has(o[0])) {
                            let n = e.get(o[0]);
                            createMapInfo(n)
                        }
                    }
                    )
                }
                ),
                        n = !0
            }
                              , 50))
    }
}

function createMapInfo(e) {
    try {
        if (console.log("smartDraw"),
        null == document.getElementById(`info_extra${e.villageId}`)) {
            let n = "#00FF00"
            , o = "#FF0000"
            , a = document.getElementById(`map_village_${e.villageId}`)
            , r = document.getElementById(`map_village_${e.villageId}`).parentElement
            , s = a.style.left
            , l = a.style.top;
            for (; null != document.getElementById(`map_icons_${e.villageId}`);)
                document.getElementById(`map_icons_${e.villageId}`).remove();
            null != document.getElementById(`map_cmdicons_${e.villageId}_0`) && document.getElementById(`map_cmdicons_${e.villageId}_0`).remove(),
            null != document.getElementById(`map_cmdicons_${e.villageId}_1`) && document.getElementById(`map_cmdicons_${e.villageId}_1`).remove();
            let i = `\n                <div class="border_info" id="info_extra${e.villageId}" style="position:absolute;left:${s};top:${l};width:51px;height:36px;z-index:10; ${`background-color:${RGB_Linear_Shade(e.p, 'rgba(0,18,160,0.7)')};outline:${RGB_Linear_Shade(e.p, 'rgb(0,18,160)')} solid 2px`}"></div>\n                <center><font color="${textColor}"  class="shadow20" style="position:absolute;left:${s};top:${l};width:14px;height:14px;z-index:11;margin-left:0px;; font-size: 12px">nr:${e.label_cluster} </font></center>\n                <center><font color="${n}"  class="shadow20" style="position:absolute;left:${s};top:${l};width:14px;height:14px;z-index:11;margin-left:0px;margin-top:11px; font-size: 12px">${parseInt(e.total_resources_get / 1e3)}k </font></center>\n                <center><font color="${o}"  class="shadow20" style="position:absolute;left:${s};top:${l};width:14px;height:14px;z-index:11;margin-left:0px;margin-top:23px; font-size: 12px">${parseInt(e.total_resources_send / 1e3)}k </font></center>\n                `;
            $(i).appendTo(r)
        }
    } catch (e) {
    }
}

function addTransportToVillageTotal(villagesData,transport) {
    villagesData.forEach((village) => {
        let tData = transport.get(village.coord);
        if(typeof tData != 'undefined') {
            for (let comand of tData) {
                village.total_wood+=comand.wood;
                village.total_stone+=comand.stone;
                village.total_iron+=comand.iron;
            }
        }
    })
}

function generateLaunchList(villagesData, routes, transport) {
    addTransportToVillageTotal(villagesData,transport);
    let x = []; // single trades
    villagesData.forEach((village) => {
        village.sentUnits = 0;
        village.notSent = null;
        village.underSent = null;
        village.routeLog = [];
        const notes = [];   // why a route was not used, for the "not sent" list
        // get min distribution multiplier
        let max = village.merchants;
        let res = [village.wood, village.stone, village.iron].map((e,i)=>Math.max(0,e-village.capacity*(whReserve/100)));
        let res_multiplier = res.map((x, i) => parseInt(x / [28, 30, 25][i]));
        res_multiplier.push(parseInt(max * 1000 / 83));
        let multiplier = Math.min(...res_multiplier);
        const startMultiplier = multiplier;
        //filter best routes first.
        village.routes = village.routes.filter(r => r.merchants > 0).sort((r1, r2) => r2.resPerH - r1.resPerH);
        village.routes.forEach(route => {
            let ttoD = transport.get(route.dcoord);
            let ttoS = transport.get(route.scoord);
            // Merchants already on this route: going there, and coming back from there. (optiMint2 added the whole
            // transport record here, which made the sum NaN and skipped the route whenever anything was on it.)
            const merchantsOf = (t) => (t && Number.isFinite(t.merchants) ? t.merchants : 0);
            let ttod = typeof ttoD != 'undefined' ? ttoD.filter(t => t.scoord == route.scoord).reduce((sum, t) => sum + merchantsOf(t), 0) : 0;
            let ttos = typeof ttoS != 'undefined' ? ttoS.filter(t => t.scoord == route.dcoord).reduce((sum, t) => sum + merchantsOf(t), 0) : 0;
            let freeMerchants = route.merchants - ttod - ttos;
            const routeLog = {dest: route.dcoord, planned: route.merchants, going: ttod, coming: ttos, sentMerchants: 0};
            village.routeLog.push(routeLog);
            if (freeMerchants <= 0 && multiplier > 11) notes.push("its merchants for " + route.dcoord + " are all on the road (" + (ttod + ttos) + " counted)");
            if (freeMerchants > 0 && multiplier > 11) {
                let rMulti = parseInt(freeMerchants * 1000 / 83)
                let target = villMap.get(route.destination);
                let res_multiplier_target = [multiplier]
                if(overflowProtection>0){ //overflow Storage setting
                    let res_target = [target.result_wood, target.result_stone, target.result_iron].map((e,i)=>Math.max(0,target.capacity*(overflowProtection/100)-e));
                    res_multiplier_target = res_target.map((x, i) => parseInt(x / [28, 30, 25][i]));
                    rMulti = Math.min(multiplier, rMulti,Math.min(...res_multiplier_target))
                } else {
                    rMulti = Math.min(multiplier, rMulti,Math.min(...res_multiplier_target))
                }
                if (rMulti <= 11) notes.push(overflowProtection > 0 && Math.min(...res_multiplier_target) <= 11
                    ? "overflow protection: " + route.dcoord + " is already " + overflowProtection + "% full"
                    : "less than one merchant load left for " + route.dcoord);
                if(rMulti > 11){
                while (rMulti * 83 % 1000 < 900 && rMulti > 0) {
                    rMulti--;
                }
                let [c, m, u] = [28, 30, 25].map(x => x * rMulti);
                multiplier -= rMulti;
                village.sentUnits += rMulti;
                routeLog.sentMerchants = Math.ceil(rMulti * 83 / 1000);
                route.merchants -= freeMerchants
                x.push({
                    total_send: c + m + u,
                    wood: c,
                    stone: m,
                    iron: u,
                    coord_origin: route.scoord,
                    name_origin: "haha",
                    id_destination: route.destination,
                    id_origin: route.source,
                    coord_destination: route.dcoord,
                    name_destination: villMap.get(route.destination).name,
                    distance: route.distance
                })
                village.result_wood-=c;
                village.result_stone-=m;
                village.result_iron-=u;
                target.result_wood+=c;
                target.result_stone+=m;
                target.result_iron+=u;
                }
            }
        })
        // Sent something, but well under what its merchants at home and its stock allow: listed too.
        const couldMerchants = Math.ceil(startMultiplier * 83 / 1000), sentMerchants = village.routeLog.reduce((t, r) => t + r.sentMerchants, 0);
        if (village.sentUnits > 0 && startMultiplier > 11 && couldMerchants - sentMerchants > 2) {
            village.underSent = "sent " + sentMerchants + " of the " + couldMerchants + " merchants it could fill" +
                (notes.length ? ": " + notes.join("; ") : "");
        }
        if (village.sentUnits === 0 && !mintIdSet.has(village.id)) {
            const what = ["wood", "clay", "iron"];
            const reserveNote = whReserve > 0 ? " after keeping " + whReserve + "% of the warehouse" : "";
            if (startMultiplier <= 11) {
                const k = res_multiplier.indexOf(startMultiplier);
                village.notSent = k === 3
                    ? "not enough merchants at home for one load (" + village.merchants + ")"
                    : "not enough " + what[k] + " for one load in coin ratio" + reserveNote + " (" + formatNumber([village.wood, village.stone, village.iron][k]) + ")";
            } else if (!village.routes.length) {
                village.notSent = "no route (all its merchants were moved to relays that are full?)";
            } else {
                village.notSent = notes.length ? notes.join("; ") : "not planned (unknown reason)";
            }
        }
    });
    villagesData.forEach((village) => {
        village.result_total = Math.max(village.result_wood,village.result_stone,village.result_iron);
    });

    let A = new Map;
    for (let e = 0; e < x.length; e++) {
        let t = x[e].id_destination
        , n = x[e].id_origin
        , o = `resource[${n}][wood]`
        , a = `resource[${n}][stone]`
        , r = `resource[${n}][iron]`
        , s = {};
        if (A.has(t)) {
            let n = A.get(t);
            n.send_resources[o] = x[e].wood,
                n.send_resources[a] = x[e].stone,
                n.send_resources[r] = x[e].iron,
                n.total_send += x[e].total_send,
                n.total_wood += x[e].wood,
                n.total_stone += x[e].stone,
                n.total_iron += x[e].iron,
                n.distance = Math.max(n.distance, x[e].distance),
                A.set(t, n)
        } else
            s[o] = x[e].wood,
                s[a] = x[e].stone,
                s[r] = x[e].iron,
                A.set(t, {
                    target_id: t,
                    coord_destination: x[e].coord_destination,
                    name_destination: x[e].name_destination,
                    send_resources: s,
                    total_send: x[e].total_send,
                    total_wood: x[e].wood,
                    total_stone: x[e].stone,
                    total_iron: x[e].iron,
                    distance: x[e].distance
                });
    }
    let D = Array.from(A.entries()).map(e => e[1]);
    D.sort((e, t) => e.total_send > t.total_send ? -1 : e.total_send < t.total_send ? 1 : 0),
        console.log("list_launches_mass", D);
    return D;
}

//###########################################################################

var headerWood = "#001a33",
    headerWoodEven = "#002e5a",
    headerStone = "#3b3b00",
    headerStoneEven = "#626200",
    headerIron = "#1e003b",
    headerIronEven = "#3c0076",
    defaultTheme = '[["theme1",["#E0E0E0","#000000","#C5979D","#2B193D","#2C365E","#484D6D","#4B8F8C","50"]],["currentTheme","theme1"],["theme2",["#E0E0E0","#000000","#F76F8E","#113537","#37505C","#445552","#294D4A","50"]],["theme3",["#E0E0E0","#000000","#ACFCD9","#190933","#665687","#7C77B9","#623B5A","50"]],["theme4",["#E0E0E0","#000000","#181F1C","#60712F","#274029","#315C2B","#214F4B","50"]],["theme5",["#E0E0E0","#000000","#9AD1D4","#007EA7","#003249","#1F5673","#1C448E","50"]],["theme6",["#E0E0E0","#000000","#EA8C55","#81171B","#540804","#710627","#9E1946","50"]],["theme7",["#E0E0E0","#000000","#754043","#37423D","#171614","#3A2618","#523A34","50"]],["theme8",["#E0E0E0","#000000","#9E0031","#8E0045","#44001A","#600047","#770058","50"]],["theme9",["#E0E0E0","#000000","#C1BDB3","#5F5B6B","#323031","#3D3B3C","#575366","50"]],["theme10",["#E0E0E0","#000000","#E6BCCD","#29274C","#012A36","#14453D","#7E52A0","50"]]]',
    localStorageThemeName = "resBalancerTheme";
if (null != localStorage.getItem(localStorageThemeName)) {
    let e = new Map(JSON.parse(localStorage.getItem(localStorageThemeName)));
    Array.from(e.keys()).forEach(t => {
        if ("currentTheme" != t) {
            let n = e.get(t);
            7 == n.length && (n.push(50),
                e.set(t, n))
        }
    }),
        localStorage.setItem(localStorageThemeName, JSON.stringify(Array.from(e.entries())))
}
var backgroundInput = "#000000",
    borderColor = "#C5979D",
    backgroundContainer = "#2B193D",
    backgroundHeader = "#2C365E",
    backgroundMainTable = "#484D6D",
    backgroundInnerTable = "#4B8F8C",
    widthInterface = 50,
    headerColorDarken = -50,
    headerColorAlternateTable = -30,
    headerColorAlternateHover = 30,
    backgroundAlternateTableEven = backgroundContainer,
    backgroundAlternateTableOdd = getColorDarker(backgroundContainer, headerColorAlternateTable);

async function main() {
    initializationTheme(),
        await $.getScript("https://dl.dropboxusercontent.com/s/i5c0so9hwsizogm/styleCSSGlobal.js?dl=0"),
        createMainInterface(),
        changeTheme()
}

function getColorDarker(e, t) {
    let n = e;
    3 === (n = n.replace(/^\s*#|\s*$/g, "")).length && (n = n.replace(/(.)/g, "$1$1"));
    let o = parseInt(n.substr(0, 2), 16),
    a = parseInt(n.substr(2, 2), 16),
    r = parseInt(n.substr(4, 2), 16);
    const s = (100 + t) / 100;
    return o = Math.round(Math.min(255, Math.max(0, o * s))),
        a = Math.round(Math.min(255, Math.max(0, a * s))),
        r = Math.round(Math.min(255, Math.max(0, r * s))),
        `#${("00" + o.toString(16)).slice(-2).toUpperCase()}${("00" + a.toString(16)).slice(-2).toUpperCase()}${("00" + r.toString(16)).slice(-2).toUpperCase()}`
}

function createMainInterface() {
    console.log("createInterface");
    let e = '\n    \n    <div id="div_container" class="scriptContainer" >\n        ' +
        '<div class="scriptHeader">\n' +
        '            <div style=" margin-top:10px;"><h2>Opti Mint Routes</h2></div>\n' +
        '            <div style="position:absolute;top:10px;right: 10px;"><a href="#" onclick="$(\'#div_container\').remove()"><img src="https://img.icons8.com/emoji/24/000000/cross-mark-button-emoji.png"/></a></div>\n' +
        '            <div style="position:absolute;top:8px;right: 35px;" id="div_minimize"><a href="#"><img src="https://img.icons8.com/plasticine/28/000000/minimize-window.png"/></a></div>\n' +
        '            <div style="position:absolute;top:10px;right: 60px;" id="div_theme"><a href="#" onclick="$(\'#theme_settings\').toggle()"><img src="https://img.icons8.com/material-sharp/24/fa314a/change-theme.png"/></a></div>\n' +
        '       </div>\n' +
        '        <div id="theme_settings"></div>\n\n' +
        '        <div id="div_body" style="height: 600px; overflow-y: auto">\n            <center>\n' +
        '                <table id="table_main"  class="scriptTable">\n' +
        '                    <tr>\n' +
        '                        <td>setting name</td>\n' +
        '                        <td>setting value</td>\n' +
        '                    </tr>\n' +
        '                    <tr>\n' +
        '                        <td>reserve warehouse</td>\n' +
        '                        <td>\n' +
        '                            <div style="display:flex;justify-content: center; align-items: center;   ">\n' +
        '                                <div><input type="number" id="nr_warehouse_reserve" class="scriptInput" placeholder="0" value="0"></div>\n' +
        '                                <div><a href="#" onclick="UI.InfoMessage(\'how many warehouse capacity do you want to keep home\',4000)"><img src="https://dsen.innogamescdn.com/asset/dbeaf8db/graphic/questionmark.png" style="width: 13px; height: 13px"/></a></div>\n' +
        '                            </div>\n' +
        '                        </td>\n' +
        '                    </tr> \n' +
        '                    <tr>\n' +
        '                        <td>request interval[min]</td>\n' +
        '                        <td>\n' +
        '                            <div style="display:flex;justify-content: center; align-items: center;">\n' +
        '                                <div><input type="number" id="nr_time_interval" class="scriptInput" min="5" placeholder="30" value="30"></div>\n' +
        '                                <div><a href="#" onclick="UI.InfoMessage(`Set to the frequency you will run this script to request resources`,15000)"><img src="https://dsen.innogamescdn.com/asset/dbeaf8db/graphic/questionmark.png" style="width: 13px; height: 13px"/></a></div>\n' +
        '                            </div>\n' +
        '                        </td>\n' +
        '                    </tr> \n\n' +
        '                    <tr>\n' +
        '                        <td>merchant travel time[min]</td>\n' +
        '                        <td>\n' +
        '                            <div style="display:flex;justify-content: center; align-items: center;">\n' +
        '                                <div><center><input type="number" id="nr_mtravel_time" class="scriptInput" placeholder="3.75" value="3.75"></div>\n' +
        '                                <div><a href="#" onclick="UI.InfoMessage(`minutes it takes a merchant to travel one field (example: 3.75)`,20000)"><img src="https://dsen.innogamescdn.com/asset/dbeaf8db/graphic/questionmark.png" style="width: 13px; height: 13px"/></a></div>\n' +
        '                            </div>\n' +
        '                        </td>\n' +
        '                    </tr>\n' +
        '                    <tr>\n' +
        '                        <td>send direct to the mint only</td>\n' +
        '                        <td>\n' +
        '                            <div style="display:flex;justify-content: center; align-items: center;">\n' +
        '                                <div><input type="checkbox" id="om_direct_only"></div>\n' +
        '                                <div><a href="#" onclick="UI.InfoMessage(`Every village sends straight to its mint. Off: far villages may send to a nearer village instead, which forwards it later.`,15000)"><img src="https://dsen.innogamescdn.com/asset/dbeaf8db/graphic/questionmark.png" style="width: 13px; height: 13px"/></a></div>\n' +
        '                            </div>\n' +
        '                        </td>\n' +
        '                    </tr>\n' +
        '                    <tr>\n' +
        '                        <td>overflow protection [only pre mint]</td>\n' +
        '                        <td>\n' +
        '                            <div style="display:flex;justify-content: center; align-items: center;">\n' +
        '                                <div><input type="number" id="overflowProtection" class="scriptInput" min="0" max="100" placeholder="0" value="0"></div>\n' +
        '                                <div><a href="#" onclick="UI.InfoMessage(`Only to be used before minting. Moves res closer to central Village. 0 = deactivated and  90 = 90% WH capacity`,15000)"><img src="https://dsen.innogamescdn.com/asset/dbeaf8db/graphic/questionmark.png" style="width: 13px; height: 13px"/></a></div>\n' +
        '                            </div>\n' +
        '                        </td>\n' +
        '                    </tr> \n\n' +
        '                </table>\n' +
        '                <table class="scriptTable" style="margin-top:8px">\n' +
        '                    <tr><td>mint village (xxx|yyy)</td><td>group that feeds it</td><td></td></tr>\n' +
        '                    <tbody id="om_mint_rows"></tbody>\n' +
        '                </table>\n' +
        '                <input class="btn" type="button" id="om_add_mint" style="margin:6px" value="+ add mint">\n' +
        '                <div style="font-size:11px">A village in more than one of these groups feeds the nearest of their mints.</div>\n' +
        '            </center>\n\n            <center>\n' +
        '                <input class="btn evt-confirm-btn btn-confirm-yes" type="button" onclick="go()" style="margin:10px" value="start">\n            </center>\n\n' +
        '            <div id="div_tables" hidden>\n' +
        '                <center><div id="table_stats" style="width:100%"></div></center><br>\n' +
        '                <center><div id="table_view" style="height:500px;width:100%;overflow:auto"></div></center>\n' +
        '            </div>\n' +
        '        </div>\n\n \n' +
        '        <div class="scriptFooter">\n            <div style=" margin-top:5px;"><h5>made by secundum, multi mint patch</h5></div>\n        </div>\n    </div>';
    if ($("#div_container").remove(),
        $("#contentContainer").eq(0).prepend(e),
        $("#mobileContent").eq(0).prepend(e),
    "desktop" != game_data.device && $("#div_body").css("height", "500px"),
        $("#div_container").css("position", "fixed"),
        $("#div_container").draggable(),
    "pt_PT" == game_data.locale && $("#tr_merchant_capacity").show(),
        $("#div_minimize").on("click", () => {
            Math.ceil($("#div_container").width() / $("body").width() * 100) >= widthInterface ? ($("#div_container").css({
                width: "10%"
            }),
                $("#div_body").hide()) : ($("#div_container").css({
                    width: `${widthInterface}%`
                }),
                $("#div_body").show())
        }),
    true) {
        loadSettings();
    }
}

// ------------------------------------------------------------------ mint rows and settings
var OM_STORE = game_data.world + "settings_optiMintMulti";
var omGroups = [];     // [{id, name}] from the group menu of the production overview
var omVillages = [];   // [{id, name, coord}] all your villages, for the mint dropdowns

// Reads your villages (all groups) and the group list from the production overview, then puts your selected group
// back, since reading with a group filter changes it in the game.
async function readVillagesAndGroups() {
    omGroups = [];
    omVillages = [];
    try {
        const doc = (new DOMParser).parseFromString(httpGet(game_data.link_base_pure + "overview_villages&mode=prod&group=0&page=-1"), "text/html");
        const seenGroup = new Set();
        for (const el of doc.querySelectorAll(".group-menu-item")) {
            const id = el.getAttribute("data-group-id");
            if (id == null || seenGroup.has(id)) continue;
            seenGroup.add(id);
            omGroups.push({id: parseInt(id, 10), name: el.textContent.trim().replace(/^[\[>]\s*|\s*[\]<]$/g, "")});
        }
        const seenVillage = new Set();
        for (const el of doc.querySelectorAll(".quickedit-vn")) {
            const text = el.textContent.trim();
            const m = [...text.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            if (!m || seenVillage.has(m[0])) continue;
            seenVillage.add(m[0]);
            omVillages.push({id: el.getAttribute("data-id"), coord: m[0], name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K\d+\s*$/, "").trim()});
        }
        omVillages.sort((p, q) => p.name.localeCompare(q.name));
        if (game_data.group_id != null && String(game_data.group_id) !== "0") {
            await omSleep(250);
            httpGet(game_data.link_base_pure + "overview_villages&mode=prod&group=" + game_data.group_id);
        }
    } catch (e) {
        console.log("reading villages and groups failed", e);
    }
    if (!omGroups.some(g => g.id === 0)) omGroups.unshift({id: 0, name: "all"});
}

function omEsc(t) {
    return String(t).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
}

// The group whose name best matches the mint's name (as the delivery planner guesses it), or null.
function guessGroup(mintName) {
    const words = String(mintName).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(w => w.length >= 4 && w !== "mint" && w !== "noble");
    let best = null, bestScore = 2;
    for (const g of omGroups) {
        if (g.id === 0) continue;
        const n = g.name.toLowerCase();
        const score = (words.some(w => n.includes(w)) ? 2 : 0) + (n.includes("mint") ? 1 : 0) - n.length / 1000;
        if (score > bestScore) { bestScore = score; best = g.id; }
    }
    return best;
}

function addMintRow(coord, groupId) {
    const opt = (value, label, sel) => '<option value="' + omEsc(value) + '"' + (sel ? " selected" : "") + ">" + omEsc(label) + "</option>";
    let mintCell;
    if (omVillages.length) {
        const list = omVillages.slice();
        if (coord && !list.some(v => v.coord === coord)) list.unshift({coord, name: "?"});   // a saved mint the list did not include
        mintCell = '<select class="om_mint">' + opt("", "- choose the mint village -", !coord) +
            list.map(v => opt(v.coord, v.name + " (" + v.coord + ")", v.coord === coord)).join("") + "</select>";
    } else {   // the village list could not be read (mobile layout, say): type the coords
        mintCell = '<input type="text" class="om_mint scriptInput" placeholder="xxx|yyy" value="' + omEsc(coord || "") + '">';
    }
    const groupCell = omGroups.length > 1
        ? '<select class="om_group">' + opt("", "- choose the group -", groupId == null) + omGroups.map(g => opt(g.id, g.name, groupId != null && String(g.id) === String(groupId))).join("") + "</select>"
        : '<input type="number" class="om_group scriptInput" value="' + (groupId != null ? omEsc(groupId) : "") + '">';
    const tr = document.createElement("tr");
    tr.innerHTML = "<td>" + mintCell + "</td><td>" + groupCell + "</td>" +
        '<td><a href="#" class="om_del" title="remove this mint">&times;</a></td>';
    tr.querySelector(".om_del").addEventListener("click", (e) => { e.preventDefault(); tr.remove(); saveSettings(); });
    tr.querySelector(".om_mint").addEventListener("change", (e) => {
        // A mint picked while no group is chosen: suggest the group whose name matches the village's.
        const g = tr.querySelector(".om_group");
        const v = omVillages.find(x => x.coord === e.target.value);
        if (v && !g.value) { const guess = guessGroup(v.name); if (guess != null) g.value = String(guess); }
    });
    tr.querySelectorAll("input, select").forEach(el => el.addEventListener("change", saveSettings));
    document.getElementById("om_mint_rows").appendChild(tr);
}

function readMintRows() {
    return Array.from(document.querySelectorAll("#om_mint_rows tr")).filter(tr => tr.querySelector(".om_mint")).map(tr => {
        const m = tr.querySelector(".om_mint").value.match(/\d{1,3}\|\d{1,3}/);
        const g = tr.querySelector(".om_group").value;
        return {coord: m ? m[0] : "", groupId: g === "" ? NaN : parseInt(g, 10)};
    });
}

function saveSettings() {
    localStorage.setItem(OM_STORE, JSON.stringify({
        reserve: document.getElementById("nr_warehouse_reserve").value,
        interval: document.getElementById("nr_time_interval").value,
        travel: document.getElementById("nr_mtravel_time").value,
        overflow: document.getElementById("overflowProtection").value,
        directOnly: document.getElementById("om_direct_only").checked,
        rows: readMintRows().map(r => ({coord: r.coord, groupId: Number.isInteger(r.groupId) ? r.groupId : null})),
    }));
}

// Mint rows for a first run: those of the delivery planner / Mint Sends, else the mint optiMint2 saved for this
// group, else every village with "mint" in its name, else one empty row.
function firstRunRows() {
    try {
        const dp = JSON.parse(localStorage.getItem("dlvp_" + (game_data.world || "world")) || "{}");
        const rows = (dp.rows || []).map(r => {
            const v = omVillages.find(x => String(x.id) === String(r.mint));
            return v ? {coord: v.coord, groupId: parseInt(r.group, 10)} : null;
        }).filter(r => r && omGroups.some(g => g.id === r.groupId));
        if (rows.length) return rows;
    } catch (e) { /* next option */ }
    let old = "";
    try { old = JSON.parse(localStorage.getItem(game_data.world + ":" + game_data.group_id + "settings_optiMint") || '""'); } catch (e) { old = ""; }
    if (old) return [{coord: String(old).trim(), groupId: game_data.group_id}];
    const named = omVillages.filter(v => /mint/i.test(v.name));
    if (named.length) return named.map(v => ({coord: v.coord, groupId: guessGroup(v.name)}));
    return [{coord: "", groupId: null}];
}

async function loadSettings() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(OM_STORE) || "null"); } catch (e) { saved = null; }
    if (saved) {
        if (saved.reserve != null) document.getElementById("nr_warehouse_reserve").value = saved.reserve;
        if (saved.interval != null) document.getElementById("nr_time_interval").value = saved.interval;
        if (saved.travel != null) document.getElementById("nr_mtravel_time").value = saved.travel;
        if (saved.overflow != null) document.getElementById("overflowProtection").value = saved.overflow;
        document.getElementById("om_direct_only").checked = !!saved.directOnly;
    }
    $("#div_container input[type=number], #div_container input[type=checkbox]").on("input change", saveSettings);
    document.getElementById("om_mint_rows").innerHTML = '<tr><td colspan="3">reading your villages&hellip;</td></tr>';
    await readVillagesAndGroups();
    document.getElementById("om_mint_rows").innerHTML = "";
    const rows = saved && Array.isArray(saved.rows) && saved.rows.length ? saved.rows : firstRunRows();
    rows.forEach(r => addMintRow(r.coord, r.groupId));
    document.getElementById("om_add_mint").addEventListener("click", () => { addMintRow("", null); saveSettings(); });
}

function changeTheme() {
    let e = `\n    <h3 style="color:${textColor};padding-left:10px;padding-top:5px">after theme is selected run the script again<h3>\n    <table class="scriptTable" >\n        \n        <tr>\n            <td>\n                <select  id="select_theme">\n                    <option value="theme1">theme1</option>\n                    <option value="theme2">theme2</option>\n                    <option value="theme3">theme3</option>\n                    <option value="theme4">theme4</option>\n                    <option value="theme5">theme5</option>\n                    <option value="theme6">theme6</option>\n                    <option value="theme7">theme7</option>\n                    <option value="theme8">theme8</option>\n                    <option value="theme9">theme9</option>\n                    <option value="theme10">theme10</option>\n                </select>\n            </td>\n            <td>value</td>\n            <td >color hex</td>\n        </tr>\n        <tr>\n            <td>textColor</td>\n            <td style="background-color:${textColor}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${textColor}"></td>\n        </tr>\n        <tr>\n            <td>backgroundInput</td>\n            <td style="background-color:${backgroundInput}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${backgroundInput}"></td>\n        </tr>\n        <tr>\n            <td>borderColor</td>\n            <td style="background-color:${borderColor}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${borderColor}"></td>\n        </tr>\n        <tr>\n            <td>backgroundContainer</td>\n            <td style="background-color:${backgroundContainer}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${backgroundContainer}"></td>\n        </tr>\n        <tr>\n            <td>backgroundHeader</td>\n            <td style="background-color:${backgroundHeader}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${backgroundHeader}"></td>\n        </tr>\n        <tr>\n            <td>backgroundMainTable</td>\n            <td style="background-color:${backgroundMainTable}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${backgroundMainTable}"></td>\n        </tr>\n        <tr>\n            <td>backgroundInnerTable</td>\n            <td style="background-color:${backgroundInnerTable}" class="td_background"></td>\n            <td><input type="text" class="scriptInput input_theme" value="${backgroundInnerTable}"></td>\n        </tr>\n        <tr>\n            <td>widthInterface</td>\n            <td><input type="range" min="25" max="100" class="slider input_theme" id="input_slider_width" value="${widthInterface}"></td>\n            <td id="td_width">${widthInterface}%</td>\n        </tr>\n        <tr >\n            <td><input class="btn evt-confirm-btn btn-confirm-yes" type="button" id="btn_save_theme" value="Save"></td>\n            <td><input class="btn evt-confirm-btn btn-confirm-yes" type="button" id="btn_reset_theme" value="Default themes"></td>\n            <td></td>\n        </tr>\n\n    </table>\n    `;
    $("#theme_settings").append(e),
        $("#theme_settings").hide();
    let t = "",
    n = [],
    o = new Map;
    if ($("#select_theme").on("change", () => {
        null != localStorage.getItem(localStorageThemeName) && (t = $("#select_theme").find(":selected").text(),
            n = Array.from($(".input_theme")).map(e => e.value.toUpperCase().trim()),
            o = new Map(JSON.parse(localStorage.getItem(localStorageThemeName))),
            console.log(t),
            console.log(o),
            n = o.get(t),
            console.log(n),
            Array.from($(".input_theme")).forEach((e, t) => {
                e.value = n[t]
            }),
            Array.from($(".td_background")).forEach((e, t) => {
                e.style.background = n[t]
            }),
            o.set("currentTheme", t),
            localStorage.setItem(localStorageThemeName, JSON.stringify(Array.from(o.entries()))))
    }),
        $("#btn_save_theme").on("click", () => {
            n = Array.from($(".input_theme")).map(e => e.value.toUpperCase().trim()),
                t = $("#select_theme").find(":selected").text();
            for (let e = 0; e < n.length - 1; e++)
                if (null == n[e].match(/#[0-9 A-F]{6}/))
                    throw UI.ErrorMessage("wrong colour: " + n[e]),
                        new Error("wrong colour");
            null != localStorage.getItem(localStorageThemeName) && (o = new Map(JSON.parse(localStorage.getItem(localStorageThemeName)))),
                o.set(t, n),
                o.set("currentTheme", t),
                localStorage.setItem(localStorageThemeName, JSON.stringify(Array.from(o.entries()))),
                console.log("saved colours for: " + t),
                UI.SuccessMessage(`saved colours for: ${t} \n run the script again`, 1e3)
        }),
        $("#btn_reset_theme").on("click", () => {
            localStorage.setItem(localStorageThemeName, defaultTheme),
                UI.SuccessMessage("run the script again", 1e3)
        }),
        $("#input_slider_width").on("input", () => {
            $("#td_width").text($("#input_slider_width").val() + "%")
        }),
    null != localStorage.getItem(localStorageThemeName)) {
        let e = (o = new Map(JSON.parse(localStorage.getItem(localStorageThemeName)))).get("currentTheme");
        document.querySelector("#select_theme").value = e
    }
}

function initializationTheme() {
    if (null != localStorage.getItem(localStorageThemeName)) {
        let e = new Map(JSON.parse(localStorage.getItem(localStorageThemeName))),
        t = e.get("currentTheme"),
        n = e.get(t);
        textColor = n[0],
            backgroundInput = n[1],
            borderColor = n[2],
            backgroundContainer = n[3],
            backgroundHeader = n[4],
            backgroundMainTable = n[5],
            backgroundInnerTable = n[6],
            widthInterface = n[7],
        "desktop" != game_data.device && (widthInterface = 98),
            backgroundAlternateTableEven = backgroundContainer,
            backgroundAlternateTableOdd = getColorDarker(backgroundContainer, headerColorAlternateTable),
            console.log("textColor: " + textColor),
            console.log("backgroundContainer: " + backgroundContainer)
    } else {
        localStorage.setItem(localStorageThemeName, defaultTheme);
        let e = new Map(JSON.parse(localStorage.getItem(localStorageThemeName))),
        t = e.get("currentTheme"),
        n = e.get(t);
        textColor = n[0],
            backgroundInput = n[1],
            borderColor = n[2],
            backgroundContainer = n[3],
            backgroundHeader = n[4],
            backgroundMainTable = n[5],
            backgroundInnerTable = n[6],
            widthInterface = n[7],
        "desktop" != game_data.device && (widthInterface = 98),
            backgroundAlternateTableEven = backgroundContainer,
            backgroundAlternateTableOdd = getColorDarker(backgroundContainer, headerColorAlternateTable)
    }
}

// One "request resources" call into village `target` from every sender in `data`. Resolves {ok, message} once the
// game answers (or after 20 s with no answer, which counts as failed).
var omSendLog = [];
var omSendStopped = false;   // set by the first failed request; reset when the script plans again   // every request of this run and its answer, for the debug report
function sendResources(target, data) {
    const query = {village: target, ajaxaction: "call", h: window.csrf_token};
    const senders = new Set(Object.keys(data).map(k => (k.match(/^resource\[(\d+)\]/) || [])[1])).size;
    const entry = {target, senders, total: Object.values(data).reduce((t, v) => t + v, 0), at: new Date().toISOString().slice(11, 19)};
    omSendLog.push(entry);
    return new Promise(resolve => {
        let done = false;
        const finish = (ok, message, response) => {
            if (done) return;
            done = true;
            entry.ok = ok;
            entry.message = message;
            try { entry.response = JSON.stringify(response).slice(0, 300); } catch (e) { entry.response = String(response); }
            console.log("send to " + target, ok, message, response);
            resolve({ok, message});
        };
        setTimeout(() => finish(false, "no answer from the game within 20 s", null), 20000);
        TribalWars.post("market", query, data, function (r) {
            const err = r && (r.error || (Array.isArray(r.errors) && r.errors.length ? r.errors.join("; ") : null));
            if (err) finish(false, String(err), r);
            else { finish(true, r && r.success ? r.success : "sent", r); if (r && r.success) UI.SuccessMessage(r.success, 1e3); }
        }, function (r) {
            finish(false, (r && (r.error || r.message)) || "the game refused the request", r);
        });
    });
}

async function createTable(e, t, n, o) {
    $("#div_tables").show()
    let a = `\n        <table  class="scriptTableAlternate">\n        <tr>\n            <td style="width:3%">nr</td>\n            <td style="width:35%">target</td>\n            <td><a href="#" id="sort_distance"><font color="${textColor}">max distance</font></a></td>\n            <td><a href="#" id="sort_total"><font color="${textColor}">total send</font></a></td>\n            <td class="hide_mobile"><a href="#" id="sort_wood"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/wood.png"/></a></td>\n            <td class="hide_mobile"><a href="#" id="sort_stone"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/stone.png"/></a></td>\n            <td class="hide_mobile"><a href="#" id="sort_iron"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/iron.png"/></a></td>\n            <td>send</td>\n        </tr>`;
    for (let t = 0; t < e.length; t++) {
        let n = e[t].target_id
        , o = e[t].total_wood
        , r = e[t].total_stone
        , s = e[t].total_iron
        , l = (e[t].id_origin,
            JSON.stringify(e[t].send_resources));
        a += `\n            <tr id="delete_row" >\n                <td>${t + 1}</td>          \n                <td><a href="${game_data.link_base_pure}info_village&id=${e[t].target_id}"><font color="${textColor}">${e[t].name_destination}</font></a></td>\n                <td>${e[t].distance.toFixed(1)}</td>\n                <td>${formatNumber(e[t].total_send)}</td>\n                <td class="hide_mobile">${formatNumber(o)}</td>\n                <td class="hide_mobile">${formatNumber(r)}</td>\n                <td class="hide_mobile">${formatNumber(s)}</td>\n                <td><input class="btn evt-confirm-btn btn-confirm-yes btn_send" target_id="${n}" data='${l}'  type="button" value="send"></td>\n   \n            </tr>`
    }
    a += "\n        </table>",
        document.getElementById("table_view").innerHTML = a,
    "desktop" != game_data.device && $(".hide_mobile").hide(),
        $(".btn_send").on("click", async e => {
            if (0 == $(e.target).is(":disabled") && !omSendStopped) {
                let t = $(e.target).attr("target_id")
                , n = JSON.parse($(e.target).attr("data"));
                console.log(t, n),
                        $(".btn_send").attr("disabled", !0);
                // optiMint2 removed the row 200 ms after sending, before the game had answered, so a refused request
                // looked sent. Now the row goes only once the game has said yes; at least 200 ms between requests.
                const result = await sendResources(t, n);
                await omSleep(200);
                const row = $(e.target).closest("#delete_row");
                if (result.ok) {
                    row.remove();
                    $(".btn_send").attr("disabled", !1);
                    if (document.getElementsByClassName("btn_send").length > 0) document.getElementsByClassName("btn_send")[0].focus();
                } else {
                    // Stop on the first failure: nothing more is sent until the script is run again.
                    omSendStopped = true;
                    row.css("background-color", "#9a0000");
                    $(e.target).attr("value", "failed");
                    UI.ErrorMessage("Request failed: " + result.message + ". Nothing more is sent: run the script again.", 8000);
                }
            }
        }
        );
    function statsRow(percentil) {
        if (!bCluster[1] || !aCluster[1]) return "";
        const bValue = bCluster[1].values.sort((a,b)=>a-b)[Math.round(bCluster[1].values.length*percentil/100)]
        const aValue = aCluster[1].values.sort((a,b)=>a-b)[Math.round(aCluster[1].values.length*percentil/100)]
        return `\n        <tr>\n            <td colspan="2">lowest value ${100-percentil+""}% all villages </td>\n            <td>${formatNumber(bValue)} res/h</td>\n            <td>${formatNumber(aValue)} res/h</td>\n            <td>${formatNumber(aValue-bValue)} res/h</td>\n       \n        </tr>`

    }
    let r = `\n        <table id="table_stats" class="scriptTable">\n
    <tr>\n<td><input class="btn evt-confirm-btn btn-confirm-yes" id="btn_result" type="button" value="results"></td>\n            <td><input class="btn evt-confirm-btn btn-confirm-yes" id="btn_cluster" type="button" value="res/h"> <input class="btn evt-confirm-btn btn-confirm-yes" id="btn_not_sent" type="button" value="left behind (${n.filter(v => v.notSent || v.underSent).length + omUnassigned.length})"></td>\n
    <td>before</td>\n            <td>after</td>\n            <td>change</td>\n        </tr>
    \n        <tr>\n            <td colspan="2">indicator good (bad) vil.</td>\n            <td>${bCluster[1] ? bCluster[1].keys.length : 0} (${bCluster[0].keys.length-mintIdSet.size})</td>\n            <td>${aCluster[1] ? aCluster[1].keys.length : 0} (${aCluster[0].keys.length-mintIdSet.size})</td>\n            <td>${(aCluster[1] ? aCluster[1].keys.length : 0)-(bCluster[1] ? bCluster[1].keys.length : 0)} </td>\n       \n        </tr>
    ${statsRow(5)} ${statsRow(10)} ${statsRow(20)} ${statsRow(30)}  </table>\n    `;
    document.getElementById("table_stats").innerHTML = r,
        $("#btn_result").on("click", () => {
            createTableResults(n)
        }
        ),
        $("#btn_cluster").on("click", () => {
            createTableClusters(n)
        }
        ),
        $("#btn_not_sent").on("click", () => {
            createTableNotSent(n)
        }
        ),
        document.getElementById("sort_distance").addEventListener("click", () => {
            e.sort((e, t) => parseFloat(e.distance) > parseFloat(t.distance) ? 1 : parseFloat(e.distance) < parseFloat(t.distance) ? -1 : 0),
                    document.getElementById("table_stats").innerHTML = "",
                    createTable(e, t, n, o)
        }
        ),
        document.getElementById("sort_total").addEventListener("click", () => {
            e.sort((e, t) => e.total_send > t.total_send ? -1 : e.total_send < t.total_send ? 1 : 0),
                    document.getElementById("table_view").innerHTML = "",
                    createTable(e, t, n, o)
        }
        ),
        document.getElementById("sort_wood").addEventListener("click", () => {
            e.sort((e, t) => e.total_wood > t.total_wood ? -1 : e.total_wood < t.total_wood ? 1 : 0),
                    document.getElementById("table_view").innerHTML = "",
                    createTable(e, t, n, o)
        }
        ),
        document.getElementById("sort_stone").addEventListener("click", () => {
            e.sort((e, t) => e.total_stone > t.total_stone ? -1 : e.total_stone < t.total_stone ? 1 : 0),
                    document.getElementById("table_view").innerHTML = "",
                    createTable(e, t, n, o)
        }
        ),
        document.getElementById("sort_iron").addEventListener("click", () => {
            e.sort((e, t) => e.total_iron > t.total_iron ? -1 : e.total_iron < t.total_iron ? 1 : 0),
                    document.getElementById("table_view").innerHTML = "",
                    createTable(e, t, n, o)
        }
        ),
    document.getElementsByClassName("btn_send").length > 0 && document.getElementsByClassName("btn_send")[0].focus(),
        window.onkeydown = function (e) {
        13 == e.which && document.getElementsByClassName("btn_send").length > 0 && document.getElementsByClassName("btn_send")[0].click()
    }
}

///////////////////////////////////////////////////////////////////create table for results////////////////////////////

function createTableResults(list_production){
    let html_end_result=`
    <center><div id="table_results" style="height:800px;width:850px;overflow:auto">
    <table id="table_stats"  class="scriptTableBalancerResult">
    <tr>
        <td>coord</td>
        <td style="width:10%"><a href="#" id="order_points"><font  color="${textColor}">points</font></a></td>
        <td style="width:10%"><a href="#" id="order_merchants"><font  color="${textColor}">merchants</font></a></td>
        <td >
            <img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/main.png"/>
            <a href="#" id="order_hours"><font  color="${textColor}">[dis]</font></a>
        </td>
        <td colspan="2">
            <a href="#" class="order_deficit">
                <center style="margin:10px"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/wood.png"/></center>
            </a>
        </td>
        <td colspan="2">
            <a href="#" class="order_deficit">
                <center style="margin:10px"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/stone.png"/></center>
            </a>
        </td>
        <td colspan="2">
            <a href="#" class="order_deficit">
                <center style="margin:10px"><img src="https://dsen.innogamescdn.com/asset/c2e59f13/graphic/buildings/iron.png"/></center>
            </a>
        </td>
        <td >
            <a href="#" class="order_wh">
            <center style="margin:10px"><img src="https://dsen.innogamescdn.com/asset/04d88c84/graphic/buildings/storage.png"/></center>
            </a>
        </td>
        <td >
            <a href="#" class="order_whp">
            <center style="margin:10px"><img src="https://dsen.innogamescdn.com/asset/04d88c84/graphic/buildings/storage.png"/></center>
            </a>
        </td>

    </tr>`



    for(let i=0;i<list_production.length;i++){



        let greenColor="#013e27",greenColorEven="#026440"//green
        let redColor="#5f0000",redColorEven="#9a0000"//red

        if(i%2!=0){
            header_status_wood =(parseInt(list_production[i].result_wood) >=0)?greenColor:redColor
            header_status_stone=(parseInt(list_production[i].result_stone)>=0)?greenColor:redColor
            header_status_iron =(parseInt(list_production[i].result_iron) >=0)?greenColor:redColor
        }
        else{
            header_status_wood =(parseInt(list_production[i].result_wood) >=0)?greenColorEven:redColorEven
            header_status_stone=(parseInt(list_production[i].result_stone)>=0)?greenColorEven:redColorEven
            header_status_iron =(parseInt(list_production[i].result_iron) >=0)?greenColorEven:redColorEven
        }

        html_end_result+=`
        <tr >
            <td><a href="${game_data.link_base_pure}info_village&id=${list_production[i].id}"><font color="${textColor}">${list_production[i].coord}</font></a>
            <td>${formatNumber(list_production[i].points)}</td>
            <td><b>${list_production[i].merchants}</b> / ${list_production[i].merchants_total}</td>
            <td>${formatNumber(parseInt(list_production[i].distanceToCentral*10)/10)}</td>
            <td>${formatNumber(list_production[i].wood)}</td>
            <td style="background-color:${header_status_wood}">${formatNumber(list_production[i].result_wood)}</td>
            <td>${formatNumber(list_production[i].stone)}</td>
            <td style="background-color:${header_status_stone}">${formatNumber(list_production[i].result_stone)}</td>
            <td>${formatNumber(list_production[i].iron)}</td>
            <td style="background-color:${header_status_iron}">${formatNumber(list_production[i].result_iron)}</td>
            <td>${formatNumber(list_production[i].capacity)}</td>
            <td style="background: #484D6D;">${formatNumber(parseInt(list_production[i].result_total/list_production[i].capacity*100))}%</td>

        </tr>
        `
    }


    html_end_result+=`
    </table>
    </div></center>
    `
    Dialog.show("content",html_end_result)
    $("#order_points").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.points>o2.points)?1:(o1.points<o2.points)?-1:0
        })
        console.log("order by points")
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
    $("#order_merchants").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.merchants>o2.merchants)?1:(o1.merchants<o2.merchants)?-1:0
        })
        console.log("order by merchants")
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
    $("#order_hours").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.distanceToCentral>o2.distanceToCentral)?-1:(o1.distanceToCentral<o2.distanceToCentral)?1:0
        })
        console.log("order by construction time")
        console.log(list_production)
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
    $(".order_deficit").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.result_total<o2.result_total)?1:(o1.result_total>o2.result_total)?-1:0

        })
        console.log("order by deficit/surplus")
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
    $(".order_wh").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.capacity>o2.capacity)?1:(o1.capacity<o2.capacity)?-1:0

        })
        console.log("order by warehouse capacity")
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
    $(".order_whp").on("click",()=>{
        list_production.sort((o1,o2)=>{
            return (o1.result_total/o1.capacity<o2.result_total/o2.capacity)?1:(o1.result_total/o1.capacity>o2.result_total/o2.capacity)?-1:0
        })
        console.log("order by warehouse capacity")
        $(".popup_box_close").click()
        createTableResults(list_production)

    })
}

///////////////////////////////////////////////////////////////////create table for villages that sent nothing///////////

function createTableNotSent(villagesData) {
    const list = villagesData.filter(v => v.notSent || v.underSent).concat(omUnassigned)
        .sort((a, b) => (b.merchants - a.merchants) || a.coord.localeCompare(b.coord));
    let html = `<div style="max-height:700px;width:900px;overflow:auto"><p>Villages that sent nothing, or much less than they could, and why. Most merchants at home first.
        <input class="btn" type="button" id="btn_debug_copy" value="copy debug report"></p>
        <textarea id="om_debug" style="width:98%;height:60px;display:none" readonly></textarea>
        <table class="scriptTable"><tr><td>village</td><td>mint</td><td>merchants home</td><td>wood</td><td>clay</td><td>iron</td><td>reason</td></tr>`;
    for (const v of list) {
        html += `<tr><td><a href="${game_data.link_base_pure}info_village&id=${v.id}"><font color="${textColor}">${v.coord}</font></a></td><td>${v.mintCoord || ""}</td>
            <td>${v.merchants}/${v.merchants_total}</td><td>${formatNumber(v.wood)}</td><td>${formatNumber(v.stone)}</td><td>${formatNumber(v.iron)}</td><td style="text-align:left">${omEsc(v.notSent || v.underSent)}</td></tr>`;
    }
    html += "</table></div>";
    Dialog.show("content", html);
    $("#btn_debug_copy").on("click", () => {
        const box = document.getElementById("om_debug");
        box.value = debugReport();
        box.style.display = "";
        box.focus();
        box.select();
        try { document.execCommand("copy"); UI.SuccessMessage("debug report copied", 1500); } catch (e) { /* the text stays selected for Ctrl+C */ }
    });
}

// Plain-text report of the last run, to paste back for debugging: settings, what was read from the transports page,
// and every village that sent nothing with its numbers and planned routes.
function debugReport() {
    const r = omLastRun;
    if (!r) return "no run yet";
    const lines = [];
    lines.push("optiMintMulti debug " + new Date().toISOString() + " world " + game_data.world + " device " + game_data.device);
    lines.push("settings: travel " + travelTimePerUnit + " interval " + tradersSendingFrequency + " reserve " + whReserve + " overflow " + overflowProtection + " directOnly " + directOnly);
    lines.push("mints: " + r.rows.map(x => x.coord + " group " + x.groupId + " (" + (r.memberOf.get(x.groupId) || new Set()).size + " villages)").join(", "));
    lines.push("villages read " + r.total + ", planned " + r.villagesData.length + ", not in a chosen group " + omUnassigned.length + ", requests " + r.launches.length);
    let tr = 0;
    r.transport.forEach(list => { tr += list.length; });
    lines.push("transports read: " + tr + " (by destination: " + Array.from(r.transport.entries()).slice(0, 8).map(([k, l]) => k + " x" + l.length).join(", ") + ")");
    Array.from(r.transport.entries()).slice(0, 3).forEach(([k, l]) => l.slice(0, 2).forEach(t => lines.push("  " + t.scoord + " -> " + k + " " + t.wood + "/" + t.stone + "/" + t.iron + " merchants " + t.merchants)));
    lines.push("left behind (coord | mint | home/total | wood/clay/iron | capacity | reason | routes: dest planned/going/coming/sent merchants):");
    for (const v of r.villagesData.filter(x => x.notSent || x.underSent).concat(omUnassigned).sort((a, b) => b.merchants - a.merchants)) {
        const routes = (v.routeLog || []).map(rt => rt.dest + " " + rt.planned + "/" + rt.going + "/" + rt.coming + "/" + rt.sentMerchants).join(", ");
        lines.push(v.coord + " | " + (v.mintCoord || "-") + " | " + v.merchants + "/" + v.merchants_total + " | " + v.wood + "/" + v.stone + "/" + v.iron + " | " + v.capacity + " | " + (v.notSent || v.underSent) + " | " + routes);
    }
    lines.push("requests sent so far: " + omSendLog.length + (omSendLog.length ? "" : " (copy this report again after sending for their answers)"));
    omSendLog.forEach(x => lines.push("  " + x.at + " into " + x.target + " from " + x.senders + " villages, " + x.total + " res: " + (x.ok == null ? "no answer yet" : (x.ok ? "OK " : "FAILED ") + x.message) + (x.ok ? "" : " | " + x.response)));
    lines.push("raw transport rows:");
    omTransportSample.forEach(x => lines.push("  " + x));
    return lines.join("\n");
}

///////////////////////////////////////////////////////////////////create table for clusters////////////////////////////

function createTableClusters(list_production){
    let html_end_result=`
    <center><div id="table_results" style="height:800px;width:700px;overflow:auto">
    <table id="table_stats" class="scriptTable">
    <tr>
        <td style="width:5%">nr</td>
        <td >coords</td>
        <td >res/h to center</td>
        <td >distance</td>
        <td >lowest of % villages</td>
    </tr>`

    let withoutCenter = list_production.filter(v => !mintIdSet.has(v.id)).sort((a,b)=>a.acutalResPErH-b.acutalResPErH);

    let greenColor="#013e27",greenColorEven="#026440"//green
    let orangeColor="#c56a1e", orangeColorEven="#a35718"
    let redColor="#5f0000",redColorEven="#9a0000"//red



    for(let i=0;i<withoutCenter.length;i++){

        let gray="#202825",grayEven="#313e39"
        let header_status_wh = (i%2==0)?gray:grayEven


        let header_status_res ="";

        if(i%2!=0){
            header_status_res = aCluster[1] && aCluster[1].keys.includes(withoutCenter[i].coord)?withoutCenter[i].acutalResPErH/aCluster[1].stats.average>0.95?greenColor:orangeColor:redColor
        }
        else{
            header_status_res = aCluster[1] && aCluster[1].keys.includes(withoutCenter[i].coord)?withoutCenter[i].acutalResPErH/aCluster[1].stats.average>0.95?greenColorEven:orangeColorEven:redColorEven
        }

        html_end_result+=`
        <tr >
            <td>${i+1}</td>
            <td>${withoutCenter[i].name}</td>
            <td style="background-color:${header_status_res}">${withoutCenter[i].acutalResPErH}</td>
            <td>${withoutCenter[i].distanceToCentral.toFixed(1)}</td>
            <td>${((withoutCenter.length-i+1)/withoutCenter.length*100).toFixed()}%</td>
        </tr>
        `
    }


    html_end_result+=`
    </table>
    </div></center>
    `
    Dialog.show("content",html_end_result)
}


function formatNumber(e) {
    return (new Intl.NumberFormat).format(e)
}

function go() {
    travelTimePerUnit = parseFloat(document.getElementById("nr_mtravel_time").value);   // optiMint2 used parseInt: 3.75 became 3
    tradersSendingFrequency = parseFloat(document.getElementById("nr_time_interval").value);
    whReserve = parseFloat(document.getElementById("nr_warehouse_reserve").value);
    overflowProtection = parseFloat(document.getElementById("overflowProtection").value);
    directOnly = document.getElementById("om_direct_only").checked;
    if (!(travelTimePerUnit > 0) || !(tradersSendingFrequency > 0)) return UI.ErrorMessage("Travel time and request interval must be above zero");
    if (!(whReserve >= 0)) whReserve = 0;
    if (!(overflowProtection >= 0)) overflowProtection = 0;
    const rows = readMintRows();
    if (!rows.length) return UI.ErrorMessage("Add at least one mint village");
    if (rows.some(r => !r.coord || !Number.isInteger(r.groupId))) return UI.ErrorMessage("Choose a mint village and a group in every row");
    if (new Set(rows.map(r => r.coord)).size < rows.length) return UI.ErrorMessage("Each mint village can only be listed once");
    saveSettings();
    start(rows);
}


main()