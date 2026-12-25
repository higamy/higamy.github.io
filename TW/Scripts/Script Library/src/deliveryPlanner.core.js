// ==================================================================== planning (calculation only, no page access)

// Merchants per market level 10..25; a storage/merchant bonus multiplies these.
const BASE_MERCHANTS = [10, 11, 14, 19, 26, 35, 46, 59, 74, 91, 110, 131, 154, 179, 206, 235];

// Storage and merchant multiplier of a village (1, 1.25, 1.5 or 1.75), worked out from its merchant count.
function bonusFactor(v) {
    const options = v.storageBonus ? [1.5, 1.75] : [1, 1.25];
    for (const f of options) {
        for (const b of BASE_MERCHANTS) {
            if (Math.floor(b * f + 0.5) === v.merchants || Math.floor(b * f) === v.merchants) return f;
        }
    }
    return v.storageBonus ? 1.5 : 1;
}
// What the village has at market 25 and warehouse 30
function maxLevelStats(v) {
    const f = bonusFactor(v);
    return { mer: f === 1.75 ? 411 : Math.floor(235 * f + 0.5), cap: 400000 * f };
}

/*
 * senders: [{id, name, x, y, mint (index into mints), mer (merchants), cap (warehouse capacity per resource),
 *            stock [wood, clay, iron] held now, prodBy [wood, clay, iron] made by its mines per hour}]
 * mints:   [{id, name, x, y}]
 * Returns {routes, manual, unroutable, stats}. Each route: {from, to (sender or mint), toMint, role, k, wood, clay, iron, hop}.
 */
function planNetwork(senders, mints, opt) {
    // chunks:   a delivery uses 1/chunks of the village's merchants. ratio: how a delivery is split into wood, clay, iron.
    // fireMin:  a route sends at most one delivery in this many minutes.
    // headroom: the network is planned for this much more than packsPct, so villages that only just keep up at
    //           packsPct get a stop as well (simulated: no different at the planned rate, clearly better above it).
    // minSave:  a village only sends to a stop if that trip is at least this many fields shorter than going direct.
    // detour:   ... and only if the path through the stop is at most this much longer than the straight line.
    // directOnly: no stops at all, every route goes straight to the mint.
    const o = Object.assign({ packsPct: 100, hours: 24, mpf: 3, maxRoutes: 250, chunks: 3, ratio: [28, 30, 25], headroom: 1.15, minSave: 2,
        detour: 1.15, tickLossMin: 2, fireMin: 2, pullEveryMin: 30, awakeFrac: 16 / 24, directOnly: false }, opt || {});
    const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const tmin = (a, b) => Math.max(1, Math.round(D(a, b) * o.mpf));         // one-way minutes
    const cyc = (a, b) => (2 * tmin(a, b) + o.tickLossMin) / 60;              // hours per round trip
    // A delivery fills k merchants exactly: wood and clay by the ratio (rounded down), iron takes the rest.
    const parts = o.ratio[0] + o.ratio[1] + o.ratio[2];
    const sizeOf = (s) => {
        const k = Math.floor(s.mer / o.chunks), load = k * 1000;
        const wood = Math.floor((load * o.ratio[0]) / parts), clay = Math.floor((load * o.ratio[1]) / parts);
        return { k, a: [wood, clay, load - wood - clay] };
    };
    // What a village has to send per hour to keep up, in loads of 1000 resources: over a day, what it holds now, the
    // packs and what its mines make. The more packs, the less the resources held now matter. Only what fits the
    // proportion of a delivery counts: without clay, a village cannot send its wood and iron in coin ratio either.
    const lamAt = (s, pct) => {
        const z = sizeOf(s), have = (i) => s.stock[i] + (pct / 100) * s.cap + s.prodBy[i] * o.hours;
        return (Math.min(have(0) / z.a[0], have(1) / z.a[1], have(2) / z.a[2]) * z.k) / o.hours;
    };

    // What a route can carry per hour, in loads of 1000: all merchants once per round trip, but with many small deliveries
    // over a short distance, not more than one delivery every fireMin minutes.
    const carries = (s, to) => Math.min(s.mer / cyc(s, to), (Math.floor(s.mer / o.chunks) * 60) / o.fireMin);

    const unroutable = senders.filter((s) => Math.floor(s.mer / o.chunks) < 1);
    const V = senders.filter((s) => Math.floor(s.mer / o.chunks) >= 1).map((s, idx) => {
        const m = mints[s.mint];
        const lam = lamAt(s, o.packsPct * o.headroom);
        const capOut = carries(s, m);
        const pull = (Math.ceil((2 * tmin(s, m) + 1) / o.pullEveryMin) * o.pullEveryMin) / 60;
        const manualCap = (s.mer * o.awakeFrac) / pull;
        return Object.assign({}, s, {
            idx, dm: D(s, m), lam, capOut, direct: Math.min(lam, capOut),
            struggling: lam > capOut + 1e-9, manualCap, manualRate: Math.min(lam, manualCap),
        });
    });
    const N = V.length;
    const nManual = Math.max(0, N - o.maxRoutes);
    // When there are more villages than routes, the ones nearest their mint go without, because those are quickly
    // emptied by hand.
    const manualOrder = V.slice().sort((a, b) => a.dm - b.dm || a.id - b.id);
    const manualRank = new Map(manualOrder.map((v, i) => [v.idx, i]));
    const strugglers = V.filter((v) => v.struggling);

    // Possible stops for each struggling village: nearer the same mint, a worthwhile saving, and close to the straight line
    const cand = new Map();
    for (const f of strugglers) {
        cand.set(f.idx, V.filter((j) => j.mint === f.mint && !j.struggling && j.idx !== f.idx && j.dm <= f.dm - 0.5 &&
            f.dm - D(f, j) >= Math.max(o.minSave, 1e-9) && D(f, j) + j.dm <= o.detour * f.dm)
            .map((j) => ({ j: j.idx, x: Math.min(f.lam, carries(f, j)) })));
    }

    // Best assignment of struggling villages to the allowed stops (greedy, then move/swap improvement)
    function assign(allowed, manualSet) {
        const inflow = new Float64Array(N), nFeed = new Int32Array(N), target = new Map();
        const feeders = strugglers.filter((f) => !manualSet.has(f.idx));
        const opts = new Map(feeders.map((f) => [f.idx, cand.get(f.idx).filter((c) => allowed.has(c.j) && !manualSet.has(c.j))]));
        const out = (j, extra) => Math.min(V[j].capOut, V[j].lam + inflow[j] + extra);
        const add = (f, c) => { target.set(f.idx, c); if (c) { inflow[c.j] += c.x; nFeed[c.j]++; } };
        const remove = (f) => { const c = target.get(f.idx); if (c) { inflow[c.j] -= c.x; nFeed[c.j]--; } target.set(f.idx, null); };
        const gainOf = (f, c) => (c ? out(c.j, c.x) - out(c.j, 0) : f.direct);  // what f adds to the total at target c (null = direct)
        feeders.forEach((f) => target.set(f.idx, null));
        for (;;) {                                                              // greedy
            let best = null;
            for (const f of feeders) {
                if (target.get(f.idx)) continue;
                for (const c of opts.get(f.idx)) {
                    const g = gainOf(f, c) - f.direct - (nFeed[c.j] ? 0 : 0.01 * f.lam);   // slight preference for stops already in use
                    if (g > 1e-6 && (!best || g > best.g + 1e-9 || (Math.abs(g - best.g) <= 1e-9 && V[c.j].dm < V[best.c.j].dm))) best = { f, c, g };
                }
            }
            if (!best) break;
            add(best.f, best.c);
        }
        for (let pass = 0; pass < 200; pass++) {                                // improvement
            let improved = false;
            for (const f of feeders) {                                          // move one village
                const cur = target.get(f.idx);
                remove(f);
                let best = cur, bestG = gainOf(f, cur);
                for (const c of [null].concat(opts.get(f.idx))) {
                    const g = gainOf(f, c);
                    if (g > bestG + 1e-6) { best = c; bestG = g; }
                }
                if (best !== cur) improved = true;
                add(f, best);
            }
            for (let a = 0; a < feeders.length; a++) {                          // swap two villages
                for (let b = a + 1; b < feeders.length; b++) {
                    const fa = feeders[a], fb = feeders[b], ca = target.get(fa.idx), cb = target.get(fb.idx);
                    if ((ca ? ca.j : -1) === (cb ? cb.j : -1)) continue;
                    const na = cb ? opts.get(fa.idx).find((c) => c.j === cb.j) : null;
                    const nb = ca ? opts.get(fb.idx).find((c) => c.j === ca.j) : null;
                    if ((cb && !na) || (ca && !nb)) continue;
                    const total = () => {
                        let t = 0;
                        for (const j of new Set([ca, cb].filter(Boolean).map((c) => c.j))) t += out(j, 0);
                        return t + (target.get(fa.idx) ? 0 : fa.direct) + (target.get(fb.idx) ? 0 : fb.direct);
                    };
                    const before = total();
                    remove(fa); remove(fb); add(fa, na); add(fb, nb);
                    if (total() > before + 1e-6) improved = true;
                    else { remove(fa); remove(fb); add(fa, ca); add(fb, cb); }
                }
            }
            if (!improved) break;
        }
        let total = 0;
        for (const v of V) {
            if (manualSet.has(v.idx)) total += v.manualRate;
            else if (v.struggling && target.get(v.idx)) continue;              // counted through its stop
            else total += out(v.idx, 0);
        }
        return { target, nFeed, total };
    }

    // Villages without a route must be the first ones in manualOrder that are not stops, so shrink the stop set
    // until no unused stop candidate should have been left without a route instead
    function solve(radius) {
        let allowed = new Set(V.filter((v) => !v.struggling && v.dm <= radius && v.capOut > v.lam).map((v) => v.idx));
        let res = null, manualSet = null;
        for (let it = 0; it < 12; it++) {
            manualSet = new Set(manualOrder.filter((v) => !allowed.has(v.idx)).slice(0, nManual).map((v) => v.idx));
            res = assign(allowed, manualSet);
            const worst = Math.max(-1, ...[...manualSet].map((i) => manualRank.get(i)));
            const used = new Set([...allowed].filter((i) => res.nFeed[i] > 0));
            // too few without a route (every village was a possible stop) would mean more routes than allowed
            const violates = manualSet.size < nManual || [...allowed].some((i) => !used.has(i) && manualRank.get(i) < worst);
            allowed = used;
            if (!violates) break;
        }
        return { res, manualSet, stops: allowed };
    }
    let best = null;
    for (const radius of o.directOnly ? [0] : [0, 3, 4, 5, 6, 7.5, 9, 12, Infinity]) {
        const s = solve(radius);
        if (s.manualSet.size < nManual) continue;               // never more routes than allowed; radius 0 always fits
        if (!best || s.res.total > best.res.total + 1e-6 ||
            (Math.abs(s.res.total - best.res.total) <= 1e-6 && s.stops.size < best.stops.size)) best = s;
    }

    const routes = [];
    for (const v of V) {
        if (best.manualSet.has(v.idx)) continue;
        const c = best.res.target.get(v.idx);
        const to = c ? V[c.j] : mints[v.mint];
        const z = sizeOf(v);
        routes.push({ from: v, to, toMint: !c, role: best.stops.has(v.idx) ? 'stop' : c ? 'feeder' : 'direct', k: z.k, wood: z.a[0], clay: z.a[1],
            iron: z.a[2], hop: D(v, to) });
    }
    const rank = { stop: 0, direct: 1, feeder: 2 };                             // forwarding routes first, feeds last
    routes.sort((p, q) => rank[p.role] - rank[q.role] || p.from.mint - q.from.mint || p.from.dm - q.from.dm);
    const manual = [...best.manualSet].map((i) => V[i]).sort((p, q) => p.mint - q.mint || p.dm - q.dm);
    // Share of what fits the proportion of a delivery that the finished network gets to the mint in a day, by the same
    // model. Villages with too few merchants for a route count as sending nothing.
    const keptUpAt = (pct) => {
        const inflow = new Float64Array(N);
        let total = 0, need = 0;
        for (const s of unroutable) need += (Math.min(...o.ratio.map((part,
            i) => (s.stock[i] + (pct / 100) * s.cap + s.prodBy[i] * o.hours) / part)) * parts) / 1000 / o.hours;
        for (const v of V) {
            need += lamAt(v, pct);
            const c = best.manualSet.has(v.idx) ? null : best.res.target.get(v.idx);
            if (c) inflow[c.j] += Math.min(lamAt(v, pct), carries(v, V[c.j]));
        }
        for (const v of V) {
            if (best.manualSet.has(v.idx)) total += Math.min(lamAt(v, pct), v.manualCap);
            else if (!best.res.target.get(v.idx)) total += Math.min(v.capOut, lamAt(v, pct) + inflow[v.idx]);
        }
        return need ? (100 * total) / need : 0;
    };
    return {
        routes, manual, unroutable,
        stats: {
            villages: N, routes: routes.length, stops: best.stops.size, feeders: routes.filter((r) => r.role === 'feeder').length,
                direct: routes.filter((r) => r.role === 'direct').length, manual: manual.length, strugglers: strugglers.length,
            estimate: keptUpAt(o.packsPct),
        },
    };
}
