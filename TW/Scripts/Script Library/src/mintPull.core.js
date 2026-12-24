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
 */
const COIN_COST = [28000, 30000, 25000];        // wood, clay, iron for one coin; only the proportion between them matters
const RES = [0, 1, 2];
const total3 = (a) => a[0] + a[1] + a[2];
const fieldsBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// The start of every plan: distances, what each village can give away, and its merchants
function planVillages(villages, mints, keepPct) {
    return villages.map((v, idx) => Object.assign({}, v, {
        idx,
        dm: v.isMint ? 0 : fieldsBetween(v, mints[v.mint]),
        incoming: v.incoming || [0, 0, 0],
        prodBy: v.prodBy || [0, 0, 0],
        avail: RES.map((r) => (v.isMint ? 0 : Math.max(0, v.stock[r] - Math.ceil((keepPct / 100) * v.cap)))),
        merLeft: v.isMint ? 0 : v.home,
        sent: [0, 0, 0], got: [0, 0, 0], role: '',
    }));
}
// Why a village cannot send anything at all, whatever the plan (null if it can)
function cannotSend(v, keepPct) {
    if (!(v.merchants > 0)) return 'it has no merchants.';
    if (!(v.home > 0)) return v.merchants === 1 ? 'its merchant is out.' : 'all its ' + v.merchants + ' merchants are out.';
    if (total3(v.avail) >= 1) return null;
    return total3(v.stock) >= 1 && keepPct > 0 ? 'it holds no more than the ' + keepPct + '% it keeps.' : 'it holds no resources.';
}
// The end of every plan: the list of sends, biggest first, and what it adds up to
function finishPlan(V, sends, minutesPerField, extra) {
    V.forEach((v) => { v.role = total3(v.sent) > 0 ? (total3(v.got) > 0 ? 'both' : 'sender') : total3(v.got) > 0 ? 'receiver' : ''; });
    const list = [...sends.values()].map((e) => ({
        from: e.from, to: e.to, wood: e.res[0], clay: e.res[1], iron: e.res[2], total: total3(e.res), merchants: Math.ceil(total3(e.res) / 1000),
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
    return (s, t, x) => {
        const key = s.idx + '>' + t.idx;
        if (!sends.has(key)) sends.set(key, { from: s, to: t, res: [0, 0, 0], hop: fieldsBetween(s, t) });
        const e = sends.get(key);
        RES.forEach((r) => { e.res[r] += x[r]; s.avail[r] -= x[r]; s.sent[r] += x[r]; t.got[r] += x[r]; });
        s.merLeft -= Math.ceil(total3(x) / 1000);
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
    const V = planVillages(villages, mints, o.keep), sends = new Map(), record = sendRecorder(sends);
    for (const v of V) {
        v.room = RES.map((r) => Math.max(0, Math.floor((o.target / 100) * v.cap - v.stock[r] - v.incoming[r] - v.prodBy[r] * o.hours)));
        v.roomBefore = v.room.slice();
    }
    const send = (s, t, x) => { record(s, t, x); RES.forEach((r) => { t.room[r] -= x[r]; }); };
    // A few rounds, because rounding to whole merchants can leave a little unused in the first one
    for (let round = 0; round < 4; round++) {
        let moved = 0;
        for (let k = 0; k < mints.length; k++) {
            const group = V.filter((v) => v.mint === k);
            // Each sender's merchants, shared between the resources in proportion to what it has of each. Only resources
            // that some village nearer the mint has room for, else merchants would be set aside for nothing.
            const canSend = new Map();
            for (const v of group) {
                const fits = RES.map((r) => (v.avail[r] >= 1 && group.some((t) => v.dm - t.dm >= o.minSave && t.room[r] >= 1) ? v.avail[r] : 0));
                const has = total3(fits), most = Math.min(v.merLeft * 1000, has);
                if (most > 0) canSend.set(v, fits.map((a) => (most * a) / has));
            }
            // 1. How much each village gives or takes: per resource, the furthest senders against the nearest room
            const give = new Map(), take = new Map();
            const add = (m, v, r, q) => { if (!m.has(v)) m.set(v, [0, 0, 0]); m.get(v)[r] += q; };
            for (const r of RES) {
                const senders = [...canSend.keys()].filter((v) => canSend.get(v)[r] >= 1).sort((a, b) => b.dm - a.dm);
                const receivers = group.filter((v) => v.room[r] >= 1).sort((a, b) => a.dm - b.dm);
                let i = 0, j = 0, left = -1, room = -1;
                while (i < senders.length && j < receivers.length) {
                    const s = senders[i], t = receivers[j];
                    if (s === t || s.dm - t.dm < o.minSave) break;
                    if (left < 0) left = canSend.get(s)[r];
                    if (room < 0) room = t.room[r];
                    const q = Math.min(left, room);
                    add(give, s, r, q); add(take, t, r, q);
                    left -= q; room -= q;
                    if (left <= 1e-6) { i++; left = -1; }
                    if (room <= 1e-6) { j++; room = -1; }
                }
            }
            // 2. Who sends to whom: the senders with the fewest possible receivers first (nearest the mint), each to
            //    the receivers nearest to it
            for (const s of [...give.keys()].sort((a, b) => a.dm - b.dm)) {
                const g = give.get(s);
                const options = [...take.keys()].filter((t) => s.dm - t.dm >= o.minSave &&
                    RES.some((r) => g[r] >= 1 && take.get(t)[r] >= 1)).sort((a, b) => fieldsBetween(s, a) - fieldsBetween(s, b));
                for (const t of options) {
                    const wants = take.get(t);
                    let x = RES.map((r) => Math.floor(Math.min(g[r], wants[r], s.avail[r], t.room[r])));
                    const fits = total3(x), carry = s.merLeft * 1000;
                    const everything = Math.ceil(total3(g)) <= fits && fits <= carry;
                    // whole merchants, except for the very last bit this sender gives
                    const q = everything ? fits : Math.floor(Math.min(fits, carry) / 1000) * 1000;
                    if (q <= 0) continue;
                    if (q < fits) x = scaleDown(x, q);
                    if (q < 1000 && q < total3(s.avail)) continue;                  // not worth a merchant
                    send(s, t, x);
                    RES.forEach((r) => { g[r] = Math.max(0, g[r] - x[r]); wants[r] = Math.max(0, wants[r] - x[r]); });
                    moved += q;
                    if (s.merLeft <= 0 || total3(g) < 1) break;
                }
            }
        }
        if (!moved) break;
    }
    // 3. Merchants that are left over. Sharing a village's load between resources and receivers can leave parts too small
    //    for a merchant, above all when few merchants are at home. So fill them with whatever fits,
    //    in villages that receive something already if possible: that takes no extra request.
    for (const s of V.filter((v) => v.merLeft > 0 && total3(v.avail) >= 1000).sort((a, b) => b.dm - a.dm)) {
        for (const t of V.filter((v) => v.mint === s.mint && s.dm - v.dm >= o.minSave &&
            total3(v.room) >= 1000).sort((a, b) => (total3(b.got) > 0) - (total3(a.got) > 0) || a.dm - b.dm)) {
            const fits = RES.map((r) => Math.min(s.avail[r], t.room[r]));
            const q = Math.floor(Math.min(total3(fits), s.merLeft * 1000) / 1000) * 1000;
            if (q > 0) send(s, t, q < total3(fits) ? scaleDown(fits, q) : fits);
            if (s.merLeft <= 0) break;
        }
    }
    for (const v of V) {
        if (v.isMint || total3(v.sent) > 0) continue;
        const nearer = V.filter((t) => t.mint === v.mint && v.dm - t.dm >= o.minSave);
        const hadRoom = nearer.some((t) => total3(RES.map((r) => Math.min(v.avail[r], t.roomBefore[r]))) >= 1000);
        v.why = cannotSend(v, o.keep) ||
            (total3(v.avail) < 1000 ? 'what it can spare is less than one merchant carries.'
                : !nearer.length ? 'it is only ' + v.dm.toFixed(1) + ' fields from its mint, and a send must bring resources at least ' + o.minSave +
                    ' fields nearer.'
                : !hadRoom ? 'the villages nearer the mint are already filled up to ' + o.target +
                    '%, counting what is on its way and what their mines add.'
                : 'other villages fill the room nearer the mint in this wave. The furthest ones go first.');
    }
    return finishPlan(V, sends, o.mpf);
}
// The three amounts scaled down to `want` in all, in the same proportion and in whole numbers
function scaleDown(x, want) {
    const all = total3(x), y = RES.map((r) => Math.floor((want * x[r]) / all));
    for (let r = 0, left = want - total3(y); left > 0; r = (r + 1) % 3) if (y[r] < x[r]) { y[r]++; left--; }
    return y;
}

/*
 * MINTING NOW: every village sends straight to its mint village, and nowhere else, what its merchants at home can
 * carry, if it arrives before the flag booster ends.
 *
 * opt: minutesLeft - minutes until the flag booster ends (Infinity if there is no end)
 *      keep        - % of its warehouse a sending village keeps
 *      mpf         - merchant minutes per field
 *
 * Coins need wood, clay and iron in a fixed proportion, and whatever a mint has too much of piles up until its
 * warehouse is full and the rest is lost. So the plan follows the deliveries in the order they arrive: a village that
 * cannot carry everything loads what the mint will be shortest of at that moment, and no village sends more of a
 * resource than the mint can turn into coins or store when it gets there. What is held back stays for a later run.
 */
function planMintNow(villages, mints, opt) {
    const o = Object.assign({ minutesLeft: Infinity, keep: 0, mpf: 3 }, opt || {});
    const V = planVillages(villages, mints, o.keep), sends = new Map(), record = sendRecorder(sends);
    let tooLate = 0, heldBack = 0;
    for (let k = 0; k < mints.length; k++) {
        const mint = V.find((v) => v.isMint && v.mint === k);
        if (!mint) continue;
        // What the mint has left over once it has made coins from what it holds and what is already on its way
        let store = afterCoins(RES.map((r) => mint.stock[r] + mint.incoming[r])).map((a) => Math.min(a, mint.cap));
        for (const s of V.filter((v) => v.mint === k && !v.isMint && total3(v.avail) > 0).sort((a, b) => a.dm - b.dm)) {
            if (s.dm * o.mpf > o.minutesLeft) { tooLate += total3(s.avail); continue; }
            if (s.merLeft <= 0) continue;
            const has = total3(s.avail), carry = s.merLeft * 1000;
            let x = has <= carry ? s.avail.slice() : evenOut(store, s.avail, carry);
            const left = afterCoins(RES.map((r) => store[r] + x[r]));
            RES.forEach((r) => { const over = Math.min(x[r], Math.max(0, Math.ceil(left[r] - mint.cap * 0.95))); x[r] -= over; heldBack += over; });
            // whole merchants, except when it is everything the village has
            const q = total3(x), want = q >= has ? q : Math.floor(q / 1000) * 1000;
            if (want <= 0) continue;
            if (want < q) x = scaleDown(x, want);
            store = afterCoins(RES.map((r) => store[r] + x[r]));
            record(s, mint, x);
        }
    }
    for (const v of V) {
        if (v.isMint || total3(v.sent) > 0) continue;
        v.why = cannotSend(v, o.keep) ||
            (v.dm * o.mpf > o.minutesLeft ? 'its merchants need ' + Math.ceil(v.dm * o.mpf) + ' minutes to the mint, and the flag booster ends in ' +
                Math.floor(o.minutesLeft) + '.'
                : 'the mint has no room for what it holds, and is short of something else to make coins with it.');
    }
    return finishPlan(V, sends, o.mpf, { tooLate, heldBack });
}
// What is left of three amounts after making as many coins from them as possible
function afterCoins(a) {
    const coins = Math.min(...RES.map((r) => a[r] / COIN_COST[r]));
    return RES.map((r) => a[r] - coins * COIN_COST[r]);
}
// `load` resources out of `avail` that bring the totals, on top of `store`, as close to the coin proportion as possible
function evenOut(store, avail, load) {
    const at = (level) => RES.map((r) => Math.max(0, Math.min(avail[r], level * COIN_COST[r] - store[r])));
    let low = 0, high = Math.max(...RES.map((r) => (store[r] + avail[r]) / COIN_COST[r]));
    for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (total3(at(mid)) < load) low = mid; else high = mid; }
    const x = at(high).map(Math.floor);
    for (let r = 0, left = load - total3(x), tries = 0; left !== 0 && tries < 9; r = (r + 1) % 3, tries++) {
        const more = Math.max(-x[r], Math.min(left, avail[r] - x[r]));
        x[r] += more; left -= more;
    }
    return x;
}
