// ==================================================================== planning (calculation only, no page access)
/*
 * Both planners take the same input and return the same kind of plan.
 *
 * villages: [{ id, name, x, y, mint (number of its mint in `mints`), isMint, cap (warehouse, per resource),
 *              stock [wood, clay, iron], incoming [wood, clay, iron] (already on its way here), prodBy [.., .., ..] per hour,
 *              home (merchants at home), merchants (in all) }]        The mint villages are in the list too; they only receive.
 * mints:    [{ id, name, x, y }]
 * returns:  { sends: [{ from, to, wood, clay, iron, total, merchants, hop (fields), saved (fields nearer), arriveMin, backMin }],
 *             villages (with dm = fields to the mint, sent and got, and why = the reason if a village sends nothing), stats }
 * Every send is in coin ratio.
 */
const COIN_COST = [28000, 30000, 25000];        // wood, clay, iron for one coin; only the proportion between them matters
const RES = [0, 1, 2];
const total3 = (a) => a[0] + a[1] + a[2];
const fieldsBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Every send is in coin ratio and fills whole merchants, so the planners count in merchants: `k` merchants carry this
const coinLoad = (k) => {
    const all = total3(COIN_COST), wood = Math.floor((k * 1000 * COIN_COST[0]) / all), clay = Math.floor((k * 1000 * COIN_COST[1]) / all);
    return [wood, clay, k * 1000 - wood - clay];
};
// ... and this many merchants can be filled in coin ratio from these amounts (or fit into this much room)
function loadsIn(amounts) {
    let k = Math.max(0, Math.floor((Math.min(...RES.map((r) => amounts[r] / COIN_COST[r])) * total3(COIN_COST)) / 1000));
    while (k > 0 && coinLoad(k).some((x, r) => x > amounts[r])) k--;
    return k;
}

// The start of every plan: distances, what each village can give away, and its merchants
function planVillages(villages, mints, keepPct) {
    const V = villages.map((v, idx) => Object.assign({}, v, {
        idx,
        dm: v.isMint ? 0 : fieldsBetween(v, mints[v.mint]),
        incoming: v.incoming || [0, 0, 0],
        prodBy: v.prodBy || [0, 0, 0],
        avail: RES.map((r) => (v.isMint ? 0 : Math.max(0, v.stock[r] - Math.ceil((keepPct / 100) * v.cap)))),
        merLeft: v.isMint ? 0 : v.home,             // merchants at home that have nothing to do yet
        sent: [0, 0, 0], got: [0, 0, 0], role: '',
    }));
    V.forEach((v) => { v.avail0 = v.avail.slice(); });
    return V;
}
// Room for more in a village that may be filled to `target` %: counts what it holds, what is on its way and `hours` of mine output
const roomIn = (v, target, hours) =>
    RES.map((r) => Math.max(0, Math.floor((target / 100) * v.cap - v.stock[r] - v.incoming[r] - v.got[r] - v.prodBy[r] * hours)));
// Why a village cannot send anything at all, whatever the plan (null if it can)
function cannotSend(v, keepPct) {
    if (!(v.merchants > 0)) return 'it has no merchants.';
    if (!(v.home > 0)) return v.merchants === 1 ? 'its merchant is out.' : 'all its ' + v.merchants + ' merchants are out.';
    if (total3(v.stock) < 1) return 'it holds no resources.';
    if (loadsIn(v.avail0) > 0) return null;
    if (keepPct > 0 && loadsIn(v.stock) > 0) return 'it holds hardly more than the ' + keepPct + '% it keeps.';
    const short = ['wood', 'clay', 'iron'].filter((name, r) => v.avail0[r] < coinLoad(1)[r]);
    return short.length > 2 ? 'what it can spare is less than one merchant carries.'
        : 'it has too little ' + short.join(' and ') + ' to send anything in coin ratio.';
}
// The end of every plan: the list of sends, biggest first, and what it adds up to
function finishPlan(V, sends, minutesPerField, extra) {
    V.forEach((v) => { v.role = total3(v.sent) > 0 ? (total3(v.got) > 0 ? 'both' : 'sender') : total3(v.got) > 0 ? 'receiver' : ''; });
    const list = [...sends.values()].map((e) => ({
        from: e.from, to: e.to, wood: e.res[0], clay: e.res[1], iron: e.res[2], total: total3(e.res), merchants: total3(e.res) / 1000,
        hop: e.hop, saved: e.from.dm - e.to.dm, arriveMin: Math.round(e.hop * minutesPerField), backMin: Math.round(2 * e.hop * minutesPerField),
    })).sort((a, b) => b.total - a.total);
    // average distance to the mint of everything the villages hold, before and after
    const held = (v, after) => total3(v.stock) + (after ? total3(v.got) - total3(v.sent) : 0);
    const meanDistance = (after) => {
        let a = 0, b = 0;
        for (const v of V) { a += held(v, after) * v.dm; b += held(v, after); }
        return b ? a / b : 0;
    };
    return {
        sends: list, villages: V,
        stats: Object.assign({
            moved: list.reduce((s, e) => s + e.total, 0),
            merchants: list.reduce((s, e) => s + e.merchants, 0),
            senders: V.filter((v) => total3(v.sent) > 0).length,
            receivers: V.filter((v) => total3(v.got) > 0).length,
            meanBefore: meanDistance(false), meanAfter: meanDistance(true),
        }, extra || {}),
    };
}
function sendRecorder(sends) {
    return (s, t, k) => {
        const x = coinLoad(k);
        const key = s.idx + '>' + t.idx;
        if (!sends.has(key)) sends.set(key, { from: s, to: t, res: [0, 0, 0], hop: fieldsBetween(s, t) });
        const e = sends.get(key);
        RES.forEach((r) => { e.res[r] += x[r]; s.avail[r] -= x[r]; s.sent[r] += x[r]; t.got[r] += x[r]; });
        s.merLeft -= k;
    };
}

/*
 * PRE-MINT: one wave that moves resources from the villages furthest from their mint into the villages nearest it,
 * using only merchants that are at home now. Run again when the merchants are back for the next wave.
 *
 * opt: target       - % of its warehouse a village may be filled to, mint villages included. Counts what it holds, what is already on its way
 *                     and what its mines add before the mint starts.
 *      hours        - hours until the mint starts (for that mine output)
 *      keep         - % of its warehouse a sending village keeps
 *      minSave      - a send must bring the resources at least this many fields nearer the mint
 *      mpf          - merchant minutes per field (only for the travel times shown)
 *
 * A thousand resources moved are worth (sender's distance to the mint) - (receiver's distance), whoever is paired
 * with whom. So the amounts come first, the furthest senders against the nearest room, which is the best possible
 * total. Then each sender gets the receivers nearest to IT, so its merchants are back soonest for the next wave.
 */
function planPreMint(villages, mints, opt) {
    const o = Object.assign({ target: 80, keep: 0, minSave: 4, hours: 0, mpf: 3 }, opt || {});
    const V = planVillages(villages, mints, o.keep), sends = new Map(), send = sendRecorder(sends);
    // How much each village can give and take, in merchants. Done again after a wave is planned, because sharing a load
    // between two receivers is rounded, and that can leave one merchant over.
    const measure = () => {
        for (const v of V) {
            v.gives = Math.min(v.merLeft, loadsIn(v.avail));
            v.takes = loadsIn(roomIn(v, o.target, o.hours));
        }
    };
    measure();
    V.forEach((v) => { v.hadRoom = v.takes > 0; });
    for (let k = 0; k < mints.length; k++) {
        const group = V.filter((v) => v.mint === k);
        while (pairUp(group, o, send)) measure();
    }
    for (const v of V) {
        if (v.isMint || total3(v.sent) > 0) continue;
        const nearer = V.filter((t) => t.mint === v.mint && v.dm - t.dm >= o.minSave);
        v.why = cannotSend(v, o.keep) ||
            (!nearer.length ? 'it is only ' + v.dm.toFixed(1) + ' fields from its mint, and a send must bring resources at least ' + o.minSave +
                ' fields nearer.'
                : !nearer.some((t) => t.hadRoom) ? 'the villages nearer the mint have no room for a load in coin ratio: they are filled up to ' +
                    o.target + '%, counting what is on its way and what their mines add.'
                : 'other villages fill the room nearer the mint in this wave. The furthest ones go first.');
    }
    return finishPlan(V, sends, o.mpf);
}
// Plans sends between the villages of one mint. Returns if there were any.
function pairUp(group, o, send) {
    // 1. How much each village gives or takes: the furthest senders against the nearest room
    const senders = group.filter((v) => v.gives > 0).sort((a, b) => b.dm - a.dm);
    const receivers = group.filter((v) => v.takes > 0).sort((a, b) => a.dm - b.dm);
    const give = new Map(), take = new Map(), add = (m, v, q) => m.set(v, (m.get(v) || 0) + q);
    for (let i = 0, j = 0; i < senders.length && j < receivers.length;) {
        const s = senders[i], t = receivers[j];
        if (s === t || s.dm - t.dm < o.minSave) break;
        const q = Math.min(s.gives - (give.get(s) || 0), t.takes - (take.get(t) || 0));
        add(give, s, q); add(take, t, q);
        if (give.get(s) >= s.gives) i++;
        if (take.get(t) >= t.takes) j++;
    }
    // 2. Who sends to whom: the senders with the fewest possible receivers first (nearest the mint), each to
    //    the receivers nearest to it
    let any = false;
    for (const s of [...give.keys()].sort((a, b) => a.dm - b.dm)) {
        const options = [...take.keys()].filter((t) => take.get(t) > 0 && s.dm - t.dm >= o.minSave)
            .sort((a, b) => fieldsBetween(s, a) - fieldsBetween(s, b));
        for (const t of options) {
            const q = Math.min(give.get(s), take.get(t), loadsIn(s.avail), loadsIn(roomIn(t, o.target, o.hours)));
            if (q <= 0) continue;
            send(s, t, q);
            any = true;
            add(give, s, -q); add(take, t, -q);
            if (give.get(s) <= 0) break;
        }
    }
    return any;
}

/*
 * MINTING NOW: every village sends what its merchants at home can carry to its mint village, if it arrives before the
 * flag booster ends. The mint turns what arrives into coins, so there is no limit for the mint villages.
 * With `relay`, villages whose own merchants cannot keep up may first send to a village on the way (see planRelays).
 *
 * opt: minutesLeft - minutes until the flag booster ends (Infinity if there is no end)
 *      keep        - % of its warehouse a sending village keeps
 *      mpf         - merchant minutes per field
 *      relay       - also send to intermediate villages
 *      every       - (relay) minutes between two runs of the script
 *      target      - (relay) % of its warehouse an intermediate village may be filled to
 */
function planMintNow(villages, mints, opt) {
    const o = Object.assign({ minutesLeft: Infinity, keep: 0, mpf: 3, relay: false, every: 30, target: 80 }, opt || {});
    const V = planVillages(villages, mints, o.keep), sends = new Map(), send = sendRecorder(sends);
    let tooLate = 0;
    for (let k = 0; k < mints.length; k++) {
        const mint = V.find((v) => v.isMint && v.mint === k), group = V.filter((v) => v.mint === k && !v.isMint);
        if (!mint) continue;
        if (o.relay) planRelays(group, o).forEach((e) => send(e.s, e.t, e.q));
        for (const s of group) {                                // everything else goes straight to the mint
            const has = loadsIn(s.avail), q = Math.min(has, s.merLeft);
            if (s.dm * o.mpf > o.minutesLeft) tooLate += has * 1000;
            else if (q > 0) send(s, mint, q);
        }
    }
    for (const v of V) {
        if (v.isMint || total3(v.sent) > 0) continue;
        v.why = cannotSend(v, o.keep) || 'its merchants need ' + Math.ceil(v.dm * o.mpf) + ' minutes to the mint, and the flag booster ends in ' +
            Math.floor(o.minutesLeft) + '.';
    }
    const through = [...sends.values()].filter((e) => !e.to.isMint);
    return finishPlan(V, sends, o.mpf, { tooLate, relays: new Set(through.map((e) => e.to)).size,
        relayed: through.reduce((a, e) => a + total3(e.res), 0) });
}

/*
 * Which villages send to an intermediate village in this run, and how much: [{ s, t, q (merchants) }].
 *
 * Merchants that come back wait until the player runs the script again. So a trip costs a whole number of runs: at 3
 * minutes per field and a run every 60 minutes, a village 12 fields away is back after 72 minutes and can send again
 * after 120. To a village 6 fields nearer it could send every 60 minutes, twice as much. That is worth doing if the village
 * itself has more than its merchants can bring to the mint, and the intermediate one has merchants to spare. How often the
 * script is run decides both, and if that is seldom enough, there is nothing to gain and nobody sends to a village in between.
 *
 * An intermediate village is never filled above `target`, counting what it holds, everything on its way, and what its mines
 * make until the last of it is there. What it will send away is not counted, so nothing overflows if the script is run late.
 */
const RELAY = {
    ahead: 150,         // minutes to plan ahead, or 3 times the way to the mint of a far village if that is longer
    minSave: 2,         // an intermediate village is at least this many fields nearer the mint
    detour: 1.15,       // and the way through it at most this much longer than the straight one
    spare: 0.5,         // count on half of its spare merchants, because resources the player adds later need some too
    worthIt: 0.8,       // it must get at least this part of what its merchants carry, or it is not worth a request
};
function planRelays(group, o) {
    const runsFor = (minutes) => Math.max(1, Math.ceil((2 * minutes) / o.every - 1e-9)) * o.every;      // out, back, and wait for the next run
    const ways = group.map((v) => v.dm * o.mpf).sort((a, b) => a - b);
    const until = Math.min(o.minutesLeft, Math.max(RELAY.ahead, 3 * (ways[Math.floor(0.9 * ways.length)] || 0)));
    const info = new Map(group.map((v) => {
        const oneWay = v.dm * o.mpf, time = until - oneWay, cost = runsFor(oneWay);     // cost: minutes one merchant needs for one trip
        const now = loadsIn(v.avail), perHour = loadsIn(v.prodBy.map((a) => a * 1000)) / 1000;
        const later = loadsIn(v.incoming) + (perHour * Math.max(0, time)) / 60;
        const can = time < 0 ? 0 : v.home + Math.floor(time / cost) * v.merchants;      // loads its merchants can bring to the mint in time
        // From the next run on, when the first resources sent to it are there: what its merchants can take, less its own
        const trips = time < o.every ? 0 : Math.floor((time - o.every) / cost) + 1;
        const spare = Math.max(0, trips * v.merchants - Math.max(0, now - v.home) - later) * RELAY.spare;
        return [v, { oneWay, cost, can, load: now + later, spare }];
    }));
    const pairs = [], lastArrival = new Map();
    for (const s of group) {
        const a = info.get(s);
        for (const t of group) {
            const b = info.get(t), hop = fieldsBetween(s, t), cost = runsFor(hop * o.mpf);
            if (t === s || s.dm - t.dm < RELAY.minSave || hop + t.dm > RELAY.detour * s.dm) continue;
            lastArrival.set(t, Math.max(hop * o.mpf, lastArrival.get(t) || 0));
            if (a.load <= a.can || s.merLeft < 1 || b.spare < 1 || hop * o.mpf + o.every + b.oneWay > until) continue;
            if (a.can > 0 && cost >= a.cost) continue;          // no faster than going to the mint
            // the merchant time it saves here, for the merchant time it takes there
            pairs.push({ s, t, cost, way: hop + t.dm, score: (a.can > 0 ? 1 - cost / a.cost : 1) / b.cost });
        }
    }
    pairs.sort((a, b) => b.score - a.score || a.way - b.way);
    const leaveOut = new Set();
    for (;;) {
        const state = new Map(group.map((v) => [v, { need: null, merchants: v.merLeft, spare: info.get(v).spare, avail: v.avail.slice(),
            room: roomIn(v, o.target, (lastArrival.get(v) || 0) / 60), got: 0 }]));
        const list = [];
        for (const { s, t, cost } of pairs) {
            if (leaveOut.has(t)) continue;
            const a = info.get(s), from = state.get(s), to = state.get(t);
            // As much as has to go to intermediate villages, so that the merchants can take the rest to the mint in time
            if (from.need == null) from.need = a.can > 0 ? (a.cost * (a.load - a.can)) / (a.cost - cost) : a.load;
            const q = Math.floor(Math.min(from.need, from.merchants, to.spare, loadsIn(from.avail), loadsIn(to.room)));
            if (q < 1) continue;
            const x = coinLoad(q);
            RES.forEach((r) => { from.avail[r] -= x[r]; to.room[r] -= x[r]; });
            from.need -= q; from.merchants -= q; to.spare -= q; to.got += q;
            list.push({ s, t, q });
        }
        // Villages that would get too little are left out, the smallest half first, and the others are planned again
        const few = group.filter((t) => state.get(t).got > 0 && state.get(t).got < RELAY.worthIt * t.merchants)
            .sort((a, b) => state.get(a).got - state.get(b).got);
        if (!few.length) return list;
        few.slice(0, Math.ceil(few.length / 2)).forEach((t) => leaveOut.add(t));
    }
}
