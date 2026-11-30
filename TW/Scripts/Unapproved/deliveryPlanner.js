/*
 * Delivery Planner
 *
 * Plans the trading routes (Account Manager > Market) that feed your mint villages, shows the
 * plan as a table and a map, and creates the routes one click at a time.
 *
 * How to use
 *   1. Run on any in-game page (desktop layout, premium + Account Manager).
 *   2. Pick each mint village and the village group that sends to it. Add a row per mint.
 *   3. Click "Calculate network". Check the table and the map.
 *   4. Click "Create next route" once per route. The button keeps focus, so holding Enter
 *      keeps sending. There is always at least 200 ms between requests.
 *
 * Rules the plan follows
 *   - Uses as many of the allowed routes as there are villages to give them to (one route per village).
 *   - A village only receives a route if it has its own route onward (a "stop").
 *   - Villages left without a route are the ones closest to their mint that are not stops.
 *   - Forwarding routes are created before the routes that feed them.
 *
 * Nothing is ever deleted. Routes that already exist are skipped.
 */
(function () {
    'use strict';

    if (window.__dlvPlanner && window.__dlvPlanner.show) { window.__dlvPlanner.show(); return; }
    if (typeof game_data === 'undefined' || !game_data.csrf) {
        alert('Run this on a Tribal Wars game page while logged in.');
        return;
    }

    // ------------------------------------------------------------------ settings
    const MIN_GAP_MS = 200;         // the game rejects requests that are closer together than this
    const REQUEST_GAP_MS = 250;     // pause between requests; anything below 200 is raised to 200
    const ROUTE_TIME = '0.001';     // "time" field of a recurring route; 0.001 fires about every 2 minutes
    const RECURRING = true;
    const ARRIVAL_TIME = true;      // same as routes created by hand
    const CHUNKS_PER_VILLAGE = 3;   // each delivery uses a third of the village's merchants (78 of 235 = 26,000 of each)
    const COIN_RATIO = [11760, 12600, 10500];   // wood, clay, iron for one coin; used by the "coin ratio" option
    // Which villages send to a stop instead of straight to the mint:
    const PLAN_HEADROOM = 1.15;     // plan for 15% more packs than entered, so villages that only just keep up get a stop too
    const MIN_SAVING_FIELDS = 2;    // the trip to the stop must be at least this many fields shorter than the trip to the mint
    const MAX_DETOUR = 1.15;        // and the path through the stop at most 15% longer than the straight line to the mint
    const VERIFY_EVERY = 1;         // read the route list to confirm after this many created routes (1 = after every route)
    const GAP_MS = Math.max(MIN_GAP_MS, REQUEST_GAP_MS);
    const STORE_KEY = 'dlvp_' + (game_data.world || 'world');

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const fmt = (n) => Number(n).toLocaleString('en-GB');
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ------------------------------------------------------------------ requests (never closer than GAP_MS)
    // One queue for the whole page, shared by every delivery script that is open: requests go out one at a
    // time, and each one starts at least GAP_MS after the previous one has finished.
    const limiter = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    const AFTER_STOP = 'No more requests will be sent. Refresh the page and run the script again.';
    // None of these words appear in a normal overview or Market Manager page, so any of them means a bot check.
    const looksLikeBotCheck = (html) => /bot[_-]?protect|bot_check|botprotection|captcha/i.test(html);
    let onHalt = () => {};          // replaced once the interface exists
    let cancelled = false;          // true while the planner is closed: nothing is sent for it

    // ANY failed request ends everything. The reason is kept on the shared queue, so every delivery script open
    // in this page stops as well, and nothing is sent again until the page is refreshed.
    function halt(reason) {
        if (!limiter.halted) limiter.halted = reason || 'A request failed.';
        onHalt();
        const e = new Error(limiter.halted);
        e.halt = true;
        return e;
    }
    // `doing` finishes the sentence "... while <doing>" that the user sees if the request fails.
    // `isPage` is false for the world settings (XML, not a game page), which are not searched for a bot check.
    function gameRequest(url, options, doing, isPage) {
        const run = async () => {
            if (limiter.halted) throw halt();
            for (let wait; (wait = limiter.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (limiter.halted) throw halt();
            if (cancelled) { const c = new Error('Cancelled: the planner was closed.'); c.cancel = true; throw c; }
            let res, text;
            try {
                res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                text = res.type === 'opaqueredirect' ? '' : await res.text();
            } catch (e) {
                throw halt('Network error while ' + doing + ' (' + (e && e.message ? e.message : e) + ').');
            } finally {
                limiter.last = Date.now();
            }
            if (res.type !== 'opaqueredirect' && !res.ok) throw halt('The game answered HTTP ' + res.status + ' while ' + doing + '.');
            if (isPage !== false && looksLikeBotCheck(text)) throw halt('Bot protection appeared while ' + doing + '.');
            return { res, text };
        };
        const result = limiter.tail.then(run);
        limiter.tail = result.catch(() => {});
        return result;
    }
    const toDoc = (html) => new DOMParser().parseFromString(html, 'text/html');
    const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;

    // ------------------------------------------------------------------ reading game pages
    function parseGroups(doc) {
        const seen = new Set(), out = [];
        for (const el of doc.querySelectorAll('.group-menu-item')) {
            const id = el.getAttribute('data-group-id');
            if (id == null || seen.has(id)) continue;
            seen.add(id);
            out.push({ id, name: el.textContent.trim().replace(/^[\[>]\s*|\s*[\]<]$/g, '') });
        }
        return out;
    }

    // Rows of the production overview (desktop layout)
    function parseProduction(doc) {
        const villages = [];
        for (const row of doc.querySelectorAll('#production_table .row_a, #production_table .row_b')) {
            const label = row.querySelector('.quickedit-vn');
            const nameEl = row.querySelector('.quickedit-label');
            const market = row.querySelector("a[href*='screen=market']");
            if (!label || !nameEl) continue;
            const text = nameEl.textContent.trim();
            const m = [...text.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            if (!m) continue;
            const bonus = row.querySelector('.bonus_icon');
            const bonusText = bonus ? bonus.getAttribute('title') || '' : '';
            const held = (type) => { const el = row.cells[3] && row.cells[3].querySelector('.' + type); return el ? toInt(el.textContent) : 0; };
            // Bonus villages that produce more: "30% more resources are produced (all resource types)" or
            // "100% higher clay production" (English wording; anything else is taken as no production bonus).
            const all = /(\d+)% more resources are produced/.exec(bonusText), one = /(\d+)% higher (wood|clay|iron) production/.exec(bonusText);
            villages.push({
                id: toInt(label.getAttribute('data-id')),
                name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K\d+\s*$/, ''),
                x: +m[1], y: +m[2],
                capacity: toInt(row.cells[4] ? row.cells[4].textContent : 0),
                merchants: market ? toInt(market.textContent.split('/')[1]) : 0,
                storageBonus: /storage/i.test(bonusText),
                stock: [held('wood'), held('stone'), held('iron')],                     // what the village holds now
                prodBonus: ['wood', 'clay', 'iron'].map((r) => (all ? +all[1] / 100 : 0) + (one && one[2] === r ? +one[1] / 100 : 0)),
            });
        }
        const head = doc.querySelector('#production_table th:nth-child(2)');
        const cm = head && head.textContent.match(/\((\d+)\)/);
        return { villages, expected: cm ? +cm[1] : null };
    }

    // The production overview as a document. Anything else that comes back (login page, another screen) is a failure,
    // except a page that still has the group menu but no table: that is a group with no villages in it.
    function productionDoc(text, doing, mayBeEmpty) {
        const doc = toDoc(text);
        if (doc.querySelector('#production_table')) return doc;
        if (mayBeEmpty && doc.querySelector('.group-menu-item')) return doc;
        throw halt('The production overview did not come back while ' + doing + ' (logged out, no premium, or not the desktop layout).');
    }
    // All villages of a group (0 = all). Asks for every page at once; if the game pages the list anyway, the
    // remaining pages are read one by one. Every page is checked, and a short list is a failure, never a result.
    async function fetchOverview(groupId, label) {
        const doing = 'reading ' + label;
        const base = game_data.link_base_pure + 'overview_villages&mode=prod&group=' + groupId;
        groupsLeft.push(String(groupId));
        const doc = productionDoc((await gameRequest(base + '&page=-1', null, doing)).text, doing, String(groupId) !== '0');
        const got = parseProduction(doc);
        const byId = new Map(got.villages.map((v) => [v.id, v]));
        if (got.expected != null && byId.size < got.expected) {
            const pages = Math.max(doc.querySelectorAll('.paged-nav-item').length, 1);
            for (let p = 0; p < pages + 1 && byId.size < got.expected; p++) {
                const page = productionDoc((await gameRequest(base + '&page=' + p, null, doing + ' (page ' + (p + 1) + ')')).text, doing + ' (page ' + (p + 1) + ')');
                for (const v of parseProduction(page).villages) byId.set(v.id, v);
            }
            if (byId.size < got.expected) throw halt('Only ' + byId.size + ' of ' + got.expected + ' villages came back while ' + doing + '.');
        }
        return { villages: [...byId.values()], groups: parseGroups(doc) };
    }

    // Reading a page with a group filter changes the group selected in the game. This puts yours back, as the
    // last request of a step, and only if a request since the last time may have left another group selected.
    const myGroup = game_data.group_id == null ? null : String(game_data.group_id);
    let groupsLeft = [];
    async function restoreGroup() {
        if (myGroup == null || groupsLeft.every((g) => g === myGroup)) { groupsLeft = []; return; }
        const doing = 'switching back to your selected group';
        productionDoc((await gameRequest(game_data.link_base_pure + 'overview_villages&mode=prod&group=' + myGroup, null, doing)).text, doing, true);
        groupsLeft = [];
    }

    // World settings (interface.php?func=get_config): speed and base mine production. Read once per world.
    async function fetchWorld() {
        try { const c = JSON.parse(localStorage.getItem(STORE_KEY + '_world') || 'null'); if (c && c.speed > 0) return c; } catch (e) { /* read it again */ }
        const { text } = await gameRequest('/interface.php?func=get_config', null, 'reading the world settings', false);
        if (!/<config[\s>]/.test(text)) throw halt('The world settings did not come back as expected (another page was returned).');
        const num = (tag) => { const m = text.match(new RegExp('<' + tag + '>\\s*([\\d.]+)\\s*</' + tag + '>')); return m ? +m[1] : null; };
        const speed = num('speed');
        if (!(speed > 0)) return null;                           // answered, but without a speed: the user types the minutes per field in
        const world = { speed, baseProd: num('base_production') || 30, mpf: Math.round((6 / speed) * 1000) / 1000 };   // merchants: 6 minutes per field at speed 1
        localStorage.setItem(STORE_KEY + '_world', JSON.stringify(world));
        return world;
    }

    // What one mine produces per hour: base x 1.163118^(level - 1) x world speed (level 30 = 2,400 at speed 1).
    // Checked against three villages in saved pages (levels 24, 29 and 30); bonuses and flags come on top.
    const MINE_GROWTH = 1.163118;
    const mineRate = (level, world) => (level > 0 ? world.baseProd * Math.pow(MINE_GROWTH, level - 1) : 5) * world.speed;

    // Mine levels per village, from the buildings overview. Checked against a saved copy of that page (30 Nov 2026):
    // rows are <tr id="v_<id>"> with the usual .quickedit-vn, and each building is a cell like
    // <td class="upgrade_building b_wood">30</td>. The column under the building's header is a second way in, in
    // case the classes change. A village that cannot be read is left out and then taken as level 30.
    function parseMines(doc) {
        const out = new Map(), table = doc.querySelector('#buildings_table');
        if (!table) return out;
        const col = {}, headRow = table.querySelector('tr');
        if (headRow) {
            [...headRow.cells].forEach((th, i) => {
                for (const b of ['wood', 'stone', 'iron']) if (new RegExp('order=' + b + '(&|"|$)|buildings/' + b + '[._]|/' + b + '\\.(png|webp)').test(th.innerHTML)) col[b] = i;
            });
        }
        for (const row of table.querySelectorAll('tr')) {
            const label = row.querySelector('.quickedit-vn'), byRowId = /^v_(\d+)$/.exec(row.id || '');
            const id = label ? toInt(label.getAttribute('data-id')) : byRowId ? +byRowId[1] : 0;
            if (!id) continue;
            const levels = ['wood', 'stone', 'iron'].map((b) => {
                const cell = row.querySelector('td.b_' + b) || (col[b] != null ? row.cells[col[b]] : null);
                const m = cell && /\d+/.exec(cell.textContent);
                return m && +m[0] <= 30 ? +m[0] : null;
            });
            if (levels.every((x) => x != null)) out.set(id, levels);
        }
        return out;
    }
    // One request, kept for 12 hours (mine levels change rarely). A failed request stops everything like any other;
    // a page that arrives but cannot be read just means level 30 is assumed.
    async function fetchMines() {
        const cacheKey = STORE_KEY + '_mines2';
        try {
            const c = JSON.parse(localStorage.getItem(cacheKey) || 'null');
            if (c && Date.now() - c.at < 12 * 3600 * 1000 && c.levels && Object.keys(c.levels).length) return new Map(Object.keys(c.levels).map((k) => [+k, c.levels[k]]));
        } catch (e) { /* read it again */ }
        const doing = 'reading the mine levels';
        const base = game_data.link_base_pure + 'overview_villages&mode=buildings&group=0';
        const read = async (page, what) => {
            const doc = toDoc((await gameRequest(base + '&page=' + page, null, what)).text);
            if (!doc.querySelector('#buildings_table') && !doc.querySelector('.group-menu-item')) throw halt('The buildings overview did not come back while ' + what + ' (logged out?).');
            return doc;
        };
        groupsLeft.push('0');
        const doc = await read(-1, doing);
        const mines = parseMines(doc);
        // The header says "Village (N)". If fewer came back and the page offers other pages, the game has split the
        // list in spite of page=-1, so read the pages one by one, as for the production overview.
        const headRow = doc.querySelector('#buildings_table tr'), count = headRow && /\((\d+)\)/.exec(headRow.textContent);
        const pages = doc.querySelectorAll('.paged-nav-item').length;
        if (count && mines.size < +count[1] && pages > 0) {
            for (let p = 0; p < pages + 1 && mines.size < +count[1]; p++) parseMines(await read(p, doing + ' (page ' + (p + 1) + ')')).forEach((v, k) => mines.set(k, v));
        }
        if (mines.size) { const levels = {}; mines.forEach((v, k) => { levels[k] = v; }); localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), levels })); }
        return mines;
    }

    const routeKey = (r) => r.sx + '|' + r.sy + '>' + r.tx + '|' + r.ty;
    function parseTradingRoutes(doc) {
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
            return { key: coordOf(c[1]) + '>' + coordOf(c[2]), wood: res(c[3], 'wood'), clay: res(c[3], 'stone'), iron: res(c[3], 'iron') };
        });
    }
    async function fetchExistingRoutes(doing) {
        groupsLeft.push('0');
        const { text } = await gameRequest(game_data.link_base_pure + 'am_market&group=0', null, doing);
        const doc = toDoc(text);
        if (!doc.querySelector('form[name="market"]')) throw halt('The Market Manager page did not come back while ' + doing + ' (logged out, or Account Manager not active).');
        return parseTradingRoutes(doc);
    }

    function routeBody(r) {
        const p = new URLSearchParams();
        p.append('start_x', r.sx);
        p.append('start_y', r.sy);
        p.append('start_input_target', r.sx + '|' + r.sy);
        p.append('target_x', r.tx);
        p.append('target_y', r.ty);
        p.append('target_input_target', r.tx + '|' + r.ty);
        p.append('resources[wood]', r.wood);
        p.append('resources[stone]', r.clay);
        p.append('resources[iron]', r.iron);
        for (let d = 1; d <= 7; d++) p.append('days[' + d + ']', 1);
        if (RECURRING) p.append('is_recurring', 1);
        p.append('time', ROUTE_TIME);
        if (ARRIVAL_TIME) p.append('is_arrival_time', 1);
        p.append('h', game_data.csrf);
        return p.toString();
    }
    const routeName = (r) => r.startName + ' -> ' + r.targetName;
    // One POST = one route, sent from the sending village (the same request the game's own form makes).
    // Returns true when the answer itself shows the new route. Returns false when the game answered with a
    // redirect, which cannot be looked into: the route then still has to be confirmed in the route list.
    async function postRoute(r) {
        const doing = 'creating the route ' + routeName(r);
        const url = game_data.link_base_pure.replace(/village=\d+/, 'village=' + r.startId) + 'am_market&trading_routes&action=new&mode=market';
        const { res, text } = await gameRequest(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: routeBody(r),
            redirect: 'manual',
        }, doing);
        if (res.type === 'opaqueredirect') return false;
        const doc = toDoc(text);
        const err = doc.querySelector('.error_box');
        if (err) throw halt('The game refused the route ' + routeName(r) + ': "' + err.textContent.trim().replace(/\s+/g, ' ') + '"');
        if (!doc.querySelector('form[name="market"]')) throw halt('An unexpected page came back while ' + doing + ' (logged out?).');
        return parseTradingRoutes(doc).some((x) => x.key === routeKey(r));
    }

    // >>> PLANNER CORE (pure functions, no page access)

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
     *            prod (what its mines produce, loads per hour; optional),
     *            stock [wood, clay, iron] held now and prodBy [wood, clay, iron] per hour (both only for opt.fromStock)}]
     * mints:   [{id, name, x, y}]
     * Returns {routes, manual, unroutable, stats}. Each route: {from, to (sender or mint), toMint, role, k, wood, clay, iron, hop}.
     */
    function planNetwork(senders, mints, opt) {
        // chunks:   a delivery uses 1/chunks of the village's merchants. ratio: how a delivery is split into wood, clay, iron.
        // headroom: the network is planned for this much more than packsPct, so villages that only just keep up at
        //           packsPct get a stop as well (simulated: no different at the planned rate, clearly better above it).
        // minSave:  a village only sends to a stop if that trip is at least this many fields shorter than going direct.
        // detour:   ... and only if the path through the stop is at most this much longer than the straight line.
        // fromStock: overnight mode. No packs and nobody pulling by hand: each village has to send what it holds now,
        //           plus what its mines add, within `hours`. Routes go to the villages with the most to send.
        const o = Object.assign({ packsPct: 300, hours: 24, mpf: 3, maxRoutes: 250, chunks: 3, ratio: [1, 1, 1], headroom: 1.15, minSave: 2, detour: 1.15, tickLossMin: 2, pullEveryMin: 30, awakeFrac: 16 / 24, fromStock: false }, opt || {});
        const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        const tmin = (a, b) => Math.max(1, Math.round(D(a, b) * o.mpf));         // one-way minutes
        const cyc = (a, b) => (2 * tmin(a, b) + o.tickLossMin) / 60;              // hours per round trip
        // loads (1000 resources) per hour a village has to send to keep up: its share of the packs plus its own mines
        const lamAt = (s, pct) => ((pct / 100) * 3 * s.cap) / o.hours / 1000 + (s.prod || 0);
        // A delivery fills k merchants exactly: wood and clay by the ratio (rounded down), iron takes the rest.
        const parts = o.ratio[0] + o.ratio[1] + o.ratio[2];
        const sizeOf = (s) => {
            const k = Math.floor(s.mer / o.chunks), load = k * 1000;
            const wood = Math.floor((load * o.ratio[0]) / parts), clay = Math.floor((load * o.ratio[1]) / parts);
            return { k, a: [wood, clay, load - wood - clay] };
        };
        // Overnight mode: loads per hour the village must send to be empty at the end. Only whole deliveries count,
        // so a village that is short of one resource has less to send than its total suggests.
        const stockRate = (s) => {
            const z = sizeOf(s), have = (i) => (s.stock ? s.stock[i] : 0) + (s.prodBy ? s.prodBy[i] : 0) * o.hours;
            return (Math.max(0, Math.floor(Math.min(have(0) / z.a[0], have(1) / z.a[1], have(2) / z.a[2]))) * z.k) / o.hours;
        };
        const headroom = o.fromStock ? 1 : o.headroom;

        const unroutable = senders.filter((s) => Math.floor(s.mer / o.chunks) < 1);
        const V = senders.filter((s) => Math.floor(s.mer / o.chunks) >= 1).map((s, idx) => {
            const m = mints[s.mint];
            const lam = o.fromStock ? stockRate(s) : lamAt(s, o.packsPct * headroom);
            const cm = cyc(s, m);
            const pull = (Math.ceil((2 * tmin(s, m) + 1) / o.pullEveryMin) * o.pullEveryMin) / 60;
            const manualCap = o.fromStock ? 0 : (s.mer * o.awakeFrac) / pull;
            return Object.assign({}, s, {
                idx, dm: D(s, m), lam, capOut: s.mer / cm, direct: Math.min(lam, s.mer / cm),
                struggling: lam * cm > s.mer + 1e-9, manualCap, manualRate: Math.min(lam, manualCap),
            });
        });
        const N = V.length;
        const nManual = Math.max(0, N - o.maxRoutes);
        const byDist = V.slice().sort((a, b) => a.dm - b.dm || a.id - b.id);
        // Which villages go without a route when there are more villages than routes. Normally the ones nearest
        // their mint, because those are pulled by hand. Overnight nobody pulls, so it is the ones with least to send.
        const manualOrder = o.fromStock ? V.slice().sort((a, b) => a.direct - b.direct || a.dm - b.dm || a.id - b.id) : byDist;
        const manualRank = new Map(manualOrder.map((v, i) => [v.idx, i]));
        const strugglers = V.filter((v) => v.struggling);

        // Possible stops for each struggling village: nearer the same mint, a worthwhile saving, and close to the straight line
        const cand = new Map();
        for (const f of strugglers) {
            cand.set(f.idx, V.filter((j) => j.mint === f.mint && !j.struggling && j.idx !== f.idx && j.dm <= f.dm - 0.5 && f.dm - D(f, j) >= Math.max(o.minSave, 1e-9) && D(f, j) + j.dm <= o.detour * f.dm)
                .map((j) => ({ j: j.idx, x: Math.min(f.lam, f.mer / cyc(f, j)) })));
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
                        const total = () => { let t = 0; for (const j of new Set([ca, cb].filter(Boolean).map((c) => c.j))) t += out(j, 0); return t + (target.get(fa.idx) ? 0 : fa.direct) + (target.get(fb.idx) ? 0 : fb.direct); };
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
                const violates = [...allowed].some((i) => !used.has(i) && manualRank.get(i) < worst);
                allowed = used;
                if (!violates) break;
            }
            return { res, manualSet, stops: allowed };
        }
        let best = null;
        for (const radius of [0, 3, 4, 5, 6, 7.5, 9, 12, Infinity]) {
            const s = solve(radius);
            if (!best || s.res.total > best.res.total + 1e-6 || (Math.abs(s.res.total - best.res.total) <= 1e-6 && s.stops.size < best.stops.size)) best = s;
        }

        const routes = [];
        for (const v of V) {
            if (best.manualSet.has(v.idx)) continue;
            const c = best.res.target.get(v.idx);
            const to = c ? V[c.j] : mints[v.mint];
            const z = sizeOf(v);
            routes.push({ from: v, to, toMint: !c, role: best.stops.has(v.idx) ? 'stop' : c ? 'feeder' : 'direct', k: z.k, wood: z.a[0], clay: z.a[1], iron: z.a[2], hop: D(v, to) });
        }
        const rank = { stop: 0, direct: 1, feeder: 2 };                             // forwarding routes first, feeds last
        routes.sort((p, q) => rank[p.role] - rank[q.role] || p.from.mint - q.from.mint || p.from.dm - q.from.dm);
        const manual = [...best.manualSet].map((i) => V[i]).sort((p, q) => p.mint - q.mint || p.dm - q.dm);
        // Share of the packs the finished network keeps up with at a given pack rate, by the same model.
        const keptUpAt = (pct) => {
            const inflow = new Float64Array(N);
            let total = 0, need = 0;
            for (const v of V) {
                need += lamAt(v, pct);
                const c = best.manualSet.has(v.idx) ? null : best.res.target.get(v.idx);
                if (c) inflow[c.j] += Math.min(lamAt(v, pct), v.mer / cyc(v, V[c.j]));
            }
            for (const v of V) {
                if (best.manualSet.has(v.idx)) total += Math.min(lamAt(v, pct), v.manualCap);
                else if (!best.res.target.get(v.idx)) total += Math.min(v.capOut, lamAt(v, pct) + inflow[v.idx]);
            }
            return need ? (100 * total) / need : 0;
        };
        // Overnight mode: how much there is to send, and how much of it the network gets to the mints in time.
        const toSend = V.reduce((s, v) => s + v.lam, 0), share = toSend ? (100 * best.res.total) / toSend : 0;
        return {
            routes, manual, unroutable,
            stats: {
                villages: N, routes: routes.length, stops: best.stops.size, feeders: routes.filter((r) => r.role === 'feeder').length, direct: routes.filter((r) => r.role === 'direct').length, manual: manual.length, strugglers: strugglers.length,
                estimate: o.fromStock ? share : keptUpAt(o.packsPct), estimateAbove: o.fromStock ? share : keptUpAt(o.packsPct * headroom),
                toSend: toSend * o.hours * 1000, sent: best.res.total * o.hours * 1000,
            },
        };
    }
    // <<< PLANNER CORE

    // ------------------------------------------------------------------ interface
    const CSS = `
#dlvp { position: fixed; top: 20px; left: 20px; right: 20px; bottom: 20px; z-index: 99990; background: #f4e4bc; border: 2px solid #7d510f; border-radius: 6px; box-shadow: 0 6px 30px rgba(0,0,0,.55); font: 13px Verdana, Arial, sans-serif; color: #3e2b0d; display: flex; flex-direction: column; }
#dlvp .dlvp-head { background: #c1a264; padding: 8px 12px; font-weight: bold; font-size: 14px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px 4px 0 0; }
#dlvp .dlvp-head a { color: #3e2b0d; text-decoration: none; font-size: 18px; padding: 0 6px; }
#dlvp .dlvp-body { padding: 12px; overflow: auto; flex: 1; }
#dlvp h3 { margin: 16px 0 6px; font-size: 14px; color: #603000; }
#dlvp td.dlvp-st { min-width: 62px; }
#dlvp h3:first-child { margin-top: 0; }
#dlvp table.dlvp-t { border-collapse: collapse; background: #fff8e6; }
#dlvp table.dlvp-t th { background: #c1a264; padding: 4px 8px; text-align: left; position: sticky; top: 0; white-space: nowrap; }
#dlvp table.dlvp-t td { padding: 3px 8px; border-bottom: 1px solid #e3d3a6; white-space: nowrap; }
#dlvp td.num, #dlvp th.num { text-align: right; }
#dlvp select, #dlvp input[type=number] { padding: 3px; font-size: 13px; }
#dlvp select { max-width: 320px; }
#dlvp .dlvp-opts { display: flex; flex-wrap: wrap; gap: 8px 22px; margin: 10px 0; align-items: center; }
#dlvp .dlvp-opts input[type=number] { width: 70px; }
#dlvp .dlvp-msg { margin-left: 10px; }
#dlvp .dlvp-bad { color: #b00000; }
#dlvp .dlvp-stats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
#dlvp .dlvp-stat { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 6px 12px; text-align: center; min-width: 110px; }
#dlvp .dlvp-stat b { display: block; font-size: 17px; color: #603000; }
#dlvp .dlvp-flex { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
#dlvp .dlvp-mapwrap { position: relative; }
#dlvp canvas { background: #fff8ee; border: 1px solid #c1a264; border-radius: 4px; display: block; cursor: crosshair; max-width: 100%; }
#dlvp .dlvp-tip { position: absolute; display: none; pointer-events: none; background: #f4e4bc; border: 1px solid #7d510f; border-radius: 3px; padding: 3px 7px; font-size: 12px; white-space: nowrap; z-index: 2; }
#dlvp .dlvp-side { flex: 1; min-width: 330px; max-width: 520px; }
#dlvp .dlvp-legend span { display: inline-flex; align-items: center; gap: 4px; margin: 0 12px 4px 0; }
#dlvp .dlvp-legend svg { width: 16px; height: 16px; }
#dlvp .dlvp-detail { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 8px; min-height: 70px; line-height: 1.5; margin: 6px 0 4px; }
#dlvp .dlvp-bar { background: #fff8e6; border: 1px solid #c1a264; height: 10px; border-radius: 5px; overflow: hidden; margin: 6px 0; }
#dlvp .dlvp-bar div { height: 100%; width: 0; background: #6c9b2d; }
#dlvp .dlvp-log { margin-top: 8px; max-height: 130px; overflow: auto; font: 11px Consolas, monospace; background: #fff8e6; border: 1px solid #c1a264; padding: 4px; }
#dlvp .dlvp-wrap { max-height: 320px; overflow: auto; border: 1px solid #c1a264; display: inline-block; max-width: 100%; }
#dlvp tr.dlvp-done td { background: #dcefc4; }
#dlvp tr.dlvp-sent td { background: #eef3c9; }
#dlvp tr.dlvp-exists td { background: #e7e7e7; }
#dlvp tr.dlvp-failed td { background: #f6c9c0; }
#dlvp tr.dlvp-next td { background: #ffe9a3; }
#dlvp .dlvp-hint { font-size: 11px; color: #6b5a3a; margin-top: 4px; }
#dlvp .dlvp-lists { display: flex; flex-wrap: wrap; gap: 12px; }
#dlvp .dlvp-list { flex: 1; min-width: 260px; }
#dlvp .dlvp-list-h { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
#dlvp .dlvp-list textarea { width: 100%; box-sizing: border-box; font: 12px Consolas, monospace; background: #fff8e6; color: #3e2b0d; border: 1px solid #c1a264; border-radius: 4px; padding: 6px; resize: vertical; }
#dlvp .dlvp-halt { background: #b00000; color: #fff; font-weight: bold; padding: 10px 12px; border-radius: 4px; margin-bottom: 12px; line-height: 1.5; position: sticky; top: 0; z-index: 3; }
#dlvp input[type=button]:disabled { opacity: .45; cursor: default; }
`;
    const COLORS = { direct: '#2a78d6', feeder: '#eb6834', stop: '#1baf7a', manual: '#7b6a5c', mint: '#f0c800', bg: '#fff8ee', grid: '#e6dcc3', text: '#3e2b0d', axis: '#8d6e63', hi: '#804000' };
    const ROLE_LABEL = { mint: 'Mint', stop: 'Stop (receives and forwards)', feeder: 'Sends to a stop', direct: 'Sends direct to the mint', manual: 'No route (pull by hand)' };

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'dlvp';
    root.innerHTML =
        '<div class="dlvp-head"><span>Delivery planner</span><a href="#" id="dlvp_close" title="Close">&times;</a></div>' +
        '<div class="dlvp-body">' +
        '<div class="dlvp-halt" id="dlvp_halt" style="display:none"></div>' +
        '<h3>1. Mint villages and the groups that send to them</h3>' +
        '<table class="dlvp-t"><thead><tr><th>Mint village</th><th>Group that sends to it</th><th></th></tr></thead><tbody id="dlvp_rows"></tbody></table>' +
        '<div style="margin-top:6px"><input type="button" class="btn" id="dlvp_add" value="+ Add mint" disabled></div>' +
        '<div class="dlvp-opts">' +
        '<span>Each delivery: <label><input type="radio" name="dlvp_split" value="equal" checked> equal amounts</label> ' +
        '<label><input type="radio" name="dlvp_split" value="coin"> coin ratio (' + COIN_RATIO.map(fmt).join(' / ') + ' wood / clay / iron)</label></span>' +
        '<label>Resource packs per 24h (%) <input type="number" id="dlvp_packs" value="300" min="1"></label>' +
        '<label>Max routes <input type="number" id="dlvp_max" value="250" min="1"></label>' +
        '<label>Merchant minutes per field <input type="number" id="dlvp_mpf" step="0.01" min="0.01"></label>' +
        '<label title="Villages with no route are not pulled while you sleep. Routes keep running.">Sleep per day (hours) <input type="number" id="dlvp_sleep" value="8" min="0" max="23" step="0.5"></label>' +
        '<label title="How often you pull the villages that have no route while you are awake.">Pull by hand every (minutes) <input type="number" id="dlvp_pull" value="30" min="1"></label>' +
        '<label title="Added to what the mines produce at their level: premium production bonus, flags and the like. Filled in from the village you are in.">Mine production bonus (%) <input type="number" id="dlvp_prodbonus" value="20" min="0" max="300"></label>' +
        '<label><input type="checkbox" id="dlvp_assume" checked> Assume market 25 and warehouse 30 everywhere</label>' +
        '<label title="For when you will be away and use no more packs. Routes are planned to move what each village holds now (read again when you calculate) plus what its mines add, within the sleep hours. Villages with the least to send get no route. Hand pulling and the pack setting are ignored, and the villages are taken as they are, not at market 25.">' +
        '<input type="checkbox" id="dlvp_night"> Overnight: no more packs, empty what the villages hold now</label>' +
        '</div>' +
        '<input type="button" class="btn" id="dlvp_calc" value="Calculate network" disabled><span class="dlvp-msg" id="dlvp_msg">Reading your villages&hellip;</span>' +
        '<div id="dlvp_result" style="display:none">' +
        '<h3>2. Proposed network</h3><div class="dlvp-stats" id="dlvp_stats"></div>' +
        '<div class="dlvp-flex"><div class="dlvp-mapwrap"><canvas id="dlvp_map" width="640" height="700"></canvas><div class="dlvp-tip" id="dlvp_tip"></div>' +
        '<div class="dlvp-hint">Hover a village to see its path. Click to pin. Scroll to zoom, drag to pan, double-click to reset.</div></div>' +
        '<div class="dlvp-side"><div class="dlvp-legend" id="dlvp_legend"></div><div class="dlvp-detail" id="dlvp_detail">Hover or click a village for details.</div>' +
        '<h3>3. Create the routes</h3><div id="dlvp_cstatus"></div><div class="dlvp-bar"><div id="dlvp_bar"></div></div><div id="dlvp_next" style="min-height:34px;margin-bottom:6px"></div>' +
        '<input type="button" class="btn" id="dlvp_go" value="Create next route" disabled> <input type="button" class="btn" id="dlvp_check" value="Check result" disabled>' +
        '<div style="margin-top:6px"><label>Confirm in the route list after every <input type="number" id="dlvp_verify" value="' + VERIFY_EVERY + '" min="1" max="50" style="width:48px"> route(s)</label></div>' +
        '<div class="dlvp-hint">One route per click; hold Enter on the button to keep going. At least ' + GAP_MS + ' ms between requests. ' +
        'The answer to a create request does not show whether the route was accepted, so the script reads the route list to confirm: after the first route always, then as often as set above, and after the last one. ' +
        'If any request fails, everything stops until you refresh the page. While routes are being created your selected group in the game shows as "all"; it is put back after the last route or a check.</div>' +
        '<div class="dlvp-log" id="dlvp_log"></div></div></div>' +
        '<h3>Village coordinates</h3><div class="dlvp-lists">' +
        [['send', 'Send resources out'], ['recv', 'Receive resources'], ['none', 'No automatic route']].map(([key, title]) =>
            '<div class="dlvp-list"><div class="dlvp-list-h"><b id="dlvp_l_' + key + '_h">' + title + '</b><input type="button" class="btn dlvp-copy" data-for="dlvp_l_' + key + '" value="Copy"></div>' +
            '<textarea id="dlvp_l_' + key + '" readonly rows="6" spellcheck="false"></textarea></div>').join('') +
        '</div><div class="dlvp-hint">Coordinates separated by a space. A stop both sends and receives, so it is in the first two lists. Mint villages are only in the second.</div>' +
        '<h3>Deliveries</h3><div class="dlvp-wrap"><table class="dlvp-t" id="dlvp_table"></table></div>' +
        '<h3 id="dlvp_manual_h">Villages with no route</h3><div class="dlvp-wrap"><table class="dlvp-t" id="dlvp_manual"></table></div>' +
        '</div></div>';
    document.body.appendChild(root);
    const $ = (id) => root.querySelector('#' + id);
    const msg = (text, bad) => { $('dlvp_msg').textContent = text; $('dlvp_msg').className = 'dlvp-msg' + (bad ? ' dlvp-bad' : ''); };
    const log = (text, bad) => { const d = document.createElement('div'); d.textContent = text; if (bad) d.className = 'dlvp-bad'; $('dlvp_log').prepend(d); };

    // ------------------------------------------------------------------ state
    let allVillages = [], groups = [];
    let world = { speed: 1, baseProd: 30, mpf: 6 }, mines = new Map();   // replaced when the page has been read
    let plan = null, nodes = [], nodeById = new Map(), feedersOf = new Map();
    let queue = [], unconfirmed = [], created = 0, skipped = 0;
    let busy = false, ready = false, overLimit = false, confirmedOnce = false, haltShown = false;
    const groupCache = new Map();   // group id -> ids of its villages; read once, kept until the page is refreshed
    let zoom = 1, panX = 0, panY = 0, hoverId = null, pinnedId = null;

    // Every button that can send a request is switched here and nowhere else.
    function lock() {
        const off = !!limiter.halted;
        $('dlvp_add').disabled = off || !ready;
        $('dlvp_calc').disabled = off || !ready || busy;
        $('dlvp_go').disabled = off || busy || overLimit || !plan || !queue.length;
        $('dlvp_check').disabled = off || busy || !plan;
    }
    // Shown once any request has failed, in this script or another delivery script on the page. It never clears.
    onHalt = () => {
        const box = $('dlvp_halt');
        box.textContent = 'Stopped. ' + limiter.halted + ' ' + AFTER_STOP;
        box.style.display = '';
        lock();
        if (!haltShown && window.UI && UI.ErrorMessage) UI.ErrorMessage('Delivery planner stopped: ' + limiter.halted, 8000);
        haltShown = true;
    };

    // ------------------------------------------------------------------ step 1: mint / group rows
    const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; } })();
    function guessGroup(mintName) {
        const words = mintName.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && w !== 'mint' && w !== 'noble');
        let best = null, bestScore = 2;
        for (const g of groups) {
            if (g.id === '0') continue;
            const n = g.name.toLowerCase();
            const score = (words.some((w) => n.includes(w)) ? 2 : 0) + (n.includes('mint') ? 1 : 0) - n.length / 1000;
            if (score > bestScore) { bestScore = score; best = g.id; }
        }
        return best;
    }
    function addRow(mintId, groupId) {
        const tr = document.createElement('tr');
        const opt = (value, label, sel) => '<option value="' + esc(value) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>';
        tr.innerHTML =
            '<td><select class="dlvp-mint">' + opt('', '- choose the mint village -', !mintId) + allVillages.map((v) => opt(v.id, v.name + ' (' + v.x + '|' + v.y + ')', String(v.id) === String(mintId))).join('') + '</select></td>' +
            '<td><select class="dlvp-group">' + opt('', '- choose the group -', !groupId) + groups.filter((g) => g.id !== '0').map((g) => opt(g.id, g.name, String(g.id) === String(groupId))).join('') + '</select></td>' +
            '<td><a href="#" class="dlvp-del" title="Remove this mint">&times;</a></td>';
        tr.querySelector('.dlvp-del').addEventListener('click', (e) => { e.preventDefault(); tr.remove(); });
        tr.querySelector('.dlvp-mint').addEventListener('change', (e) => {
            const g = tr.querySelector('.dlvp-group');
            const v = allVillages.find((x) => String(x.id) === e.target.value);
            if (v && !g.value) g.value = guessGroup(v.name) || '';
        });
        $('dlvp_rows').appendChild(tr);
    }
    const readRows = () => [...$('dlvp_rows').querySelectorAll('tr')].map((tr) => ({ mint: tr.querySelector('.dlvp-mint').value, group: tr.querySelector('.dlvp-group').value }));

    // ------------------------------------------------------------------ step 2: calculate
    async function calculate() {
        if (limiter.halted) return onHalt();
        if (busy) return;
        const rows = readRows();
        const packs = parseFloat($('dlvp_packs').value), maxRoutes = parseInt($('dlvp_max').value, 10), mpf = parseFloat($('dlvp_mpf').value);
        const split = root.querySelector('input[name="dlvp_split"]:checked').value;      // 'equal' or 'coin'
        if (!rows.length || rows.some((r) => !r.mint || !r.group)) return msg('Choose a mint village and a group in every row.', true);
        if (new Set(rows.map((r) => r.mint)).size < rows.length) return msg('Each mint village can only be listed once.', true);
        const sleep = parseFloat($('dlvp_sleep').value), pullEvery = parseFloat($('dlvp_pull').value);
        const prodBonus = parseFloat($('dlvp_prodbonus').value), night = $('dlvp_night').checked;
        if (!(packs > 0) || !(maxRoutes > 0) || !(mpf > 0)) return msg('Packs, max routes and minutes per field must all be above zero.', true);
        if (!(sleep >= 0 && sleep < 24)) return msg('Sleep per day must be from 0 to under 24 hours.', true);
        if (!(pullEvery > 0)) return msg('The minutes between pulls by hand must be above zero.', true);
        if (!(prodBonus >= 0)) return msg('The mine production bonus must be zero or more.', true);
        if (night && !(sleep > 0)) return msg('Overnight mode plans for the sleep hours, so those must be above zero.', true);
        busy = true; lock();
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({ rows, packs, maxRoutes, split, sleep, pullEvery, prodBonus, assume: $('dlvp_assume').checked }));
            // All requests of this step first: the groups not read yet, the existing routes, then your group back.
            for (const g of new Set(rows.map((r) => r.group))) {
                if (groupCache.has(g)) continue;
                const name = (groups.find((x) => x.id === g) || { name: g }).name;
                msg('Reading group ' + name + '…');
                groupCache.set(g, new Set((await fetchOverview(g, 'the group ' + name)).villages.map((v) => v.id)));
            }
            if (night) {                 // overnight mode plans from what the villages hold right now, so read that again
                msg('Reading what the villages hold now…');
                allVillages = (await fetchOverview(0, 'what the villages hold now')).villages.sort((a, b) => a.name.localeCompare(b.name));
            }
            msg('Reading the routes that already exist…');
            const existing = await fetchExistingRoutes('reading the routes that already exist');
            await restoreGroup();
            const members = groupCache;
            const vById = new Map(allVillages.map((v) => [v.id, v]));
            const mints = rows.map((r) => vById.get(+r.mint));
            const mintIds = new Set(mints.map((m) => m.id));
            const assume = $('dlvp_assume').checked;
            const senders = [];
            for (const v of allVillages) {
                if (mintIds.has(v.id)) continue;
                let bestMint = -1, bestD = Infinity;
                rows.forEach((r, k) => {
                    if (!members.get(r.group).has(v.id)) return;
                    const d = Math.hypot(v.x - mints[k].x, v.y - mints[k].y);
                    if (d < bestD) { bestD = d; bestMint = k; }
                });
                if (bestMint < 0) continue;
                // Overnight mode takes the villages as they are; otherwise the "assume market 25" box decides.
                const st = assume && !night ? maxLevelStats(v) : { mer: v.merchants, cap: v.capacity };
                // What the mines add per hour: by level (30 where the level could not be read), world speed, the
                // account-wide bonus from the box, and the village's own production bonus if it is a bonus village.
                const levels = mines.get(v.id) || [30, 30, 30];
                const prodBy = levels.map((lv, i) => mineRate(lv, world) * (1 + prodBonus / 100 + (v.prodBonus ? v.prodBonus[i] : 0)));
                senders.push({ id: v.id, name: v.name, x: v.x, y: v.y, mint: bestMint, mer: st.mer, cap: st.cap, merNow: v.merchants, stock: v.stock, prodBy, prod: (prodBy[0] + prodBy[1] + prodBy[2]) / 1000 });
            }
            if (!senders.length) throw new Error('The chosen groups contain no villages apart from the mints.');
            // The network is the same for both delivery options; only the split of each delivery into wood, clay and iron differs.
            // Normally: villages with no route are pulled by hand every `pullEvery` minutes, except while you sleep.
            // Overnight: no packs and no pulls, and `sleep` hours to move what the villages hold.
            const next = planNetwork(senders, mints, { packsPct: packs, mpf, maxRoutes, chunks: CHUNKS_PER_VILLAGE, ratio: split === 'coin' ? COIN_RATIO : [1, 1, 1], headroom: PLAN_HEADROOM, minSave: MIN_SAVING_FIELDS, detour: MAX_DETOUR, pullEveryMin: pullEvery, awakeFrac: (24 - sleep) / 24, fromStock: night, hours: night ? sleep : 24 });
            if (!next.routes.length) throw new Error(night ? 'No village holds a full delivery, so there is nothing to plan.' : 'No routes could be planned for these villages.');
            next.mints = mints;
            next.night = night;
            next.hours = sleep;
            next.packs = packs;
            next.maxRoutes = maxRoutes;
            next.sendRoutes = next.routes.map((r, n) => ({ n, startId: r.from.id, sx: r.from.x, sy: r.from.y, tx: r.to.x, ty: r.to.y, wood: r.wood, clay: r.clay, iron: r.iron, startName: r.from.name, targetName: r.to.name, status: '' }));
            plan = next;                 // the old plan is only replaced once everything has been read
            startCreation(existing);
            renderPlan();
            msg(plan.stats.routes + ' routes planned for ' + plan.stats.villages + ' villages' + (night ? ', from what they hold now.' : '.'));
        } catch (e) {
            if (e.halt) msg('');
            else msg(e.cancel ? 'Stopped because the planner was closed. Your selected group in the game may have been left changed.' : e.message, true);
        }
        busy = false; renderCreate();
        if (!$('dlvp_go').disabled) $('dlvp_go').focus();
    }

    // ------------------------------------------------------------------ step 3: creating routes
    function applyLimit(existingCount, others) {
        overLimit = existingCount + queue.length > plan.maxRoutes;
        if (overLimit) log('Creating ' + queue.length + ' more would make ' + (existingCount + queue.length) + ' routes, over the limit of ' + plan.maxRoutes + '. Delete the ' + others + ' routes that are not in the plan, then calculate again.', true);
    }
    function startCreation(existing) {
        queue = []; unconfirmed = []; created = 0; skipped = 0; $('dlvp_log').textContent = '';
        const byKey = new Map(existing.map((x) => [x.key, x]));
        const planKeys = new Set(plan.sendRoutes.map(routeKey));
        let different = 0;
        for (const r of plan.sendRoutes) {
            const have = byKey.get(routeKey(r));
            if (!have) { queue.push(r); continue; }
            r.status = 'exists'; skipped++;
            if (have.wood !== r.wood || have.clay !== r.clay || have.iron !== r.iron) { different++; r.status = 'exists (other amounts)'; }
        }
        const others = existing.filter((x) => !planKeys.has(x.key)).length;
        log(existing.length + ' routes exist now: ' + skipped + ' from this plan' + (different ? ' (' + different + ' with other amounts, left as they are)' : '') + ', ' + others + ' not in the plan. ' + queue.length + ' to create.');
        if (others > 0) log(others + ' existing routes are not part of this plan and will keep running. Delete them first if they belong to an old layout.', true);
        applyLimit(existing.length, others);
    }
    function renderCreate() {
        const sent = unconfirmed.length, done = created + sent;
        $('dlvp_cstatus').textContent = plan ? created + ' created' + (sent ? ', ' + sent + ' sent and not yet confirmed' : '') + ', ' + queue.length + ' to go' + (skipped ? ' (' + skipped + ' already existed)' : '') : '';
        $('dlvp_bar').style.width = (plan ? (done + queue.length ? Math.round((100 * done) / (done + queue.length)) : 100) : 0) + '%';
        const waiting = plan && queue.length && !overLimit && !limiter.halted;
        if (waiting) {
            const r = queue[0];
            $('dlvp_next').innerHTML = 'Next: <b>' + esc(r.startName) + ' (' + r.sx + '|' + r.sy + ')</b> &rarr; <b>' + esc(r.targetName) + ' (' + r.tx + '|' + r.ty + ')</b><br>' + fmt(r.wood) + ' wood, ' + fmt(r.clay) + ' clay, ' + fmt(r.iron) + ' iron';
        } else $('dlvp_next').textContent = plan && !queue.length && !limiter.halted ? 'Nothing left to create. Use "Check result" to confirm.' : '';
        lock();
        if (plan) {
            const next = waiting ? queue[0].n : -1;
            for (const tr of $('dlvp_table').querySelectorAll('tbody tr')) {
                const r = plan.sendRoutes[+tr.dataset.n];
                if (!r) continue;
                tr.className = r.status === 'created' ? 'dlvp-done' : r.status === 'sent' ? 'dlvp-sent' : r.status.startsWith('exists') ? 'dlvp-exists' : r.status === 'failed' ? 'dlvp-failed' : r.n === next ? 'dlvp-next' : '';
                tr.querySelector('.dlvp-st').textContent = r.status || (r.n === next ? 'next' : '');
            }
        }
    }
    // Settles the routes that were sent but not yet seen. Each one must be in the route list; if one is not,
    // the game did not create it (logged out, bot check, refused) and everything stops.
    function confirmSent(existing) {
        if (!unconfirmed.length) return;
        const have = new Set(existing.map((x) => x.key));
        const missing = unconfirmed.filter((r) => !have.has(routeKey(r)));
        for (const r of unconfirmed) {
            if (have.has(routeKey(r))) { r.status = 'created'; created++; } else r.status = 'failed';
        }
        const ok = unconfirmed.filter((r) => r.status === 'created');
        unconfirmed = [];
        if (missing.length) throw halt('The request for ' + routeName(missing[0]) + (missing.length > 1 ? ' and ' + (missing.length - 1) + ' more' : '') + ' was sent, but the route is not in the route list.');
        confirmedOnce = true;
        log(ok.length === 1 ? routeName(ok[0]) + ': created, confirmed in the route list' : ok.length + ' routes confirmed in the route list');
    }
    // One click = one route. Nothing here repeats by itself, and any failure ends in halt().
    async function createNext() {
        if (limiter.halted) return onHalt();
        if (busy || overLimit || !plan || !queue.length) return;
        busy = true; renderCreate();
        const r = queue[0];
        try {
            const shown = await postRoute(r);
            queue.shift();
            if (shown) { r.status = 'created'; created++; log(routeName(r) + ': created'); }
            else {
                r.status = 'sent'; unconfirmed.push(r);
                const every = Math.min(50, Math.max(1, parseInt($('dlvp_verify').value, 10) || 1));
                if (!confirmedOnce || unconfirmed.length >= every || !queue.length) confirmSent(await fetchExistingRoutes('confirming the route ' + routeName(r)));
                else log(routeName(r) + ': sent');
            }
            if (!queue.length) {
                await restoreGroup();
                if (window.UI && UI.SuccessMessage) UI.SuccessMessage('All routes created (' + created + ')', 5000);
            }
        } catch (e) {
            if (e.halt) { if (queue[0] === r) r.status = 'failed'; }
            else if (e.cancel) log('Stopped because the planner was closed.', true);
            else halt('Unexpected error while creating the route ' + routeName(r) + ' (' + e.message + ').');
        }
        busy = false; renderCreate();
        if (!$('dlvp_go').disabled) $('dlvp_go').focus();
    }
    async function checkResult() {
        if (limiter.halted) return onHalt();
        if (busy || !plan) return;
        busy = true; renderCreate();
        try {
            const existing = await fetchExistingRoutes('checking the route list');
            await restoreGroup();
            confirmSent(existing);
            const have = new Set(existing.map((x) => x.key));
            const planKeys = new Set(plan.sendRoutes.map(routeKey));
            const missing = plan.sendRoutes.filter((r) => !have.has(routeKey(r)));
            for (const r of plan.sendRoutes) if (have.has(routeKey(r)) && !r.status) r.status = 'exists';
            missing.forEach((r) => { r.status = ''; });
            queue = missing;
            created = plan.sendRoutes.filter((r) => r.status === 'created').length;
            log('Check: ' + have.size + ' routes exist in total, ' + (plan.sendRoutes.length - missing.length) + ' of ' + plan.sendRoutes.length + ' planned routes are there' + (missing.length ? ', ' + missing.length + ' missing and queued' : ''), missing.length > 0);
            applyLimit(existing.length, existing.filter((x) => !planKeys.has(x.key)).length);
        } catch (e) {
            if (!e.halt) log(e.cancel ? 'Stopped because the planner was closed.' : e.message, true);
        }
        busy = false; renderCreate();
        if (!$('dlvp_go').disabled) $('dlvp_go').focus();
    }

    // ------------------------------------------------------------------ table, stats, map
    function renderPlan() {
        $('dlvp_result').style.display = '';
        const s = plan.stats;
        const millions = (n) => (n / 1e6).toFixed(1) + 'M';
        const cards = [[s.routes + ' / ' + $('dlvp_max').value, 'Routes used'], [s.direct, 'Send direct'], [s.feeders, 'Send to a stop'], [s.stops, 'Stops (all forward)'], [s.manual, 'No route']].concat(plan.night
            ? [[millions(s.toSend), 'To send (whole deliveries, incl. ' + plan.hours + 'h of mines)'], [millions(s.sent) + ' (' + s.estimate.toFixed(0) + '%)', 'Sent within ' + plan.hours + 'h (model)']]
            : [[s.estimate.toFixed(1) + '%', 'Kept up with at ' + plan.packs + '% packs (model)'], [s.estimateAbove.toFixed(1) + '%', 'at ' + Math.round(plan.packs * PLAN_HEADROOM) + '% packs (model)']]);
        $('dlvp_stats').innerHTML = cards.map(([v, l]) => '<div class="dlvp-stat"><b>' + v + '</b>' + l + '</div>').join('');
        const mintName = (k) => plan.mints[k].name.replace(/ Noble$/, '');
        const roleText = { stop: 'Stop', direct: 'Direct', feeder: 'To stop' };
        $('dlvp_table').innerHTML = '<thead><tr><th class="num">#</th><th>Status</th><th>From</th><th>To</th><th>Type</th><th class="num">Wood</th><th class="num">Clay</th><th class="num">Iron</th><th class="num">Merchants</th><th class="num">Fields</th><th class="num">Fields to mint</th><th>Mint</th></tr></thead><tbody>' +
            plan.routes.map((r, n) => '<tr data-n="' + n + '"><td class="num">' + (n + 1) + '</td><td class="dlvp-st"></td><td>' + esc(r.from.name) + ' (' + r.from.x + '|' + r.from.y + ')</td><td>' + esc(r.to.name) + ' (' + r.to.x + '|' + r.to.y + ')</td><td>' + roleText[r.role] + '</td><td class="num">' + fmt(r.wood) + '</td><td class="num">' + fmt(r.clay) + '</td><td class="num">' + fmt(r.iron) + '</td><td class="num">' + r.k + '</td><td class="num">' + r.hop.toFixed(1) + '</td><td class="num">' + r.from.dm.toFixed(1) + '</td><td>' + esc(mintName(r.from.mint)) + '</td></tr>').join('') + '</tbody>';
        // The three coordinate lists: villages that send, villages that receive (mints and stops), and the rest.
        const co = (v) => v.x + '|' + v.y;
        const receivers = [...new Set(plan.mints.map(co).concat(plan.routes.filter((r) => !r.toMint).map((r) => co(r.to))))];
        const lists = {
            send: ['Send resources out', plan.routes.map((r) => co(r.from)), ''],
            recv: ['Receive resources', receivers, ': ' + plan.mints.length + ' mint' + (plan.mints.length === 1 ? '' : 's') + ', ' + (receivers.length - plan.mints.length) + ' stops'],
            none: ['No automatic route', plan.manual.concat(plan.unroutable).map(co), ''],
        };
        for (const key of Object.keys(lists)) {
            const [title, coords, extra] = lists[key];
            $('dlvp_l_' + key + '_h').textContent = title + ' (' + coords.length + extra + ')';
            $('dlvp_l_' + key).value = coords.join(' ');
        }
        const unroutable = plan.unroutable.length ? ' (plus ' + plan.unroutable.length + ' without enough merchants for a route)' : '';
        $('dlvp_manual_h').textContent = (plan.night ? 'Villages with no route - the ones with the least to send (' : 'Villages with no route - pull these by hand (') + plan.manual.length + ')' + unroutable;
        $('dlvp_manual').innerHTML = '<thead><tr><th>Mint</th><th>Village</th><th class="num">Fields to mint</th><th class="num">Merchants</th></tr></thead><tbody>' +
            plan.manual.map((v) => '<tr><td>' + esc(mintName(v.mint)) + '</td><td>' + esc(v.name) + ' (' + v.x + '|' + v.y + ')</td><td class="num">' + v.dm.toFixed(1) + '</td><td class="num">' + v.mer + '</td></tr>').join('') +
            plan.unroutable.map((v) => '<tr><td>' + esc(mintName(v.mint)) + '</td><td>' + esc(v.name) + ' (' + v.x + '|' + v.y + ')</td><td class="num"></td><td class="num">' + v.mer + '</td></tr>').join('') + '</tbody>';

        nodes = []; nodeById = new Map(); feedersOf = new Map();
        plan.mints.forEach((m, k) => nodes.push({ id: m.id, name: m.name, x: m.x, y: m.y, role: 'mint', mintIdx: k }));
        for (const r of plan.routes) nodes.push({ id: r.from.id, name: r.from.name, x: r.from.x, y: r.from.y, role: r.role, to: r.to.id, hop: r.hop, dm: r.from.dm, k: r.k, wood: r.wood, clay: r.clay, iron: r.iron, mintIdx: r.from.mint });
        for (const v of plan.manual) nodes.push({ id: v.id, name: v.name, x: v.x, y: v.y, role: 'manual', dm: v.dm, mintIdx: v.mint });
        nodes.forEach((n) => nodeById.set(n.id, n));
        for (const n of nodes) if (n.to != null) { if (!feedersOf.has(n.to)) feedersOf.set(n.to, []); feedersOf.get(n.to).push(n); }
        const shape = (role) => role === 'mint' ? '<svg viewBox="0 0 20 20"><polygon points="10,1 12.5,7.2 19,7.6 14,11.8 15.6,18.3 10,14.8 4.4,18.3 6,11.8 1,7.6 7.5,7.2" fill="' + COLORS.mint + '" stroke="#3e2b0d"/></svg>'
            : role === 'stop' ? '<svg viewBox="0 0 20 20"><polygon points="10,2 18,10 10,18 2,10" fill="' + COLORS.stop + '"/></svg>'
            : role === 'manual' ? '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5.5" fill="none" stroke="' + COLORS.manual + '" stroke-width="2.5"/></svg>'
            : '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5.5" fill="' + COLORS[role] + '"/></svg>';
        $('dlvp_legend').innerHTML = ['mint', 'direct', 'feeder', 'stop', 'manual'].map((r) => '<span>' + shape(r) + ROLE_LABEL[r] + '</span>').join('');
        zoom = 1; panX = 0; panY = 0; hoverId = null; pinnedId = null;
        drawMap(); updateDetail(); renderCreate();
    }
    function pathOf(n) { const p = [n]; let c = n, g = 0; while (c && c.to != null && g++ < 20) { c = nodeById.get(c.to); p.push(c); } return p; }
    function upstreamOf(n) { const out = [], st = [...(feedersOf.get(n.id) || [])]; while (st.length) { const f = st.pop(); out.push(f); for (const g of feedersOf.get(f.id) || []) st.push(g); } return out; }
    function updateDetail() {
        const n = nodeById.get(hoverId != null ? hoverId : pinnedId);
        if (!n) { $('dlvp_detail').textContent = 'Hover or click a village for details.'; return; }
        const lines = ['<b>' + esc(n.name) + '</b> (' + n.x + '|' + n.y + ') &middot; ' + ROLE_LABEL[n.role] + (n.dm != null ? ' &middot; ' + n.dm.toFixed(1) + ' fields from its mint' : '')];
        if (n.to != null) lines.push('Sends ' + fmt(n.wood) + ' / ' + fmt(n.clay) + ' / ' + fmt(n.iron) + ' per delivery (' + n.k + ' merchants), ' + n.hop.toFixed(1) + ' fields. Path: ' + pathOf(n).map((p) => esc(p.name)).join(' &rarr; '));
        if (n.role === 'manual') lines.push('No route: pull its resources by hand from the mint.');
        const fs = feedersOf.get(n.id) || [];
        if (fs.length) lines.push('Receives ' + fs.length + ' route' + (fs.length > 1 ? 's' : '') + (n.role === 'mint' ? '.' : ': ' + fs.map((f) => esc(f.name)).join(', ')));
        $('dlvp_detail').innerHTML = lines.join('<br>');
    }
    function drawMap() {
        const canvas = $('dlvp_map'), ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx || !nodes.length) return;
        const W = canvas.width, H = canvas.height, mg = { t: 14, r: 14, b: 26, l: 38 }, pw = W - mg.l - mg.r, ph = H - mg.t - mg.b;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const n of nodes) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); }
        const rx = (maxX - minX) * 1.1 + 4, ry = (maxY - minY) * 1.1 + 4;
        const scale = Math.min(pw / rx, ph / ry) * zoom, vx = pw / scale, vy = ph / scale;
        const x0 = (minX + maxX) / 2 + panX - vx / 2, y0 = (minY + maxY) / 2 + panY - vy / 2;
        const P = (x, y) => ({ cx: mg.l + (x - x0) * scale, cy: mg.t + (y - y0) * scale });   // y grows southward, as in game
        canvas._t = { P, scale };
        ctx.clearRect(0, 0, W, H); ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, W, H);
        const rough = Math.max(vx, vy) / 8, mag = Math.pow(10, Math.floor(Math.log10(rough))), nm = rough / mag, step = (nm < 1.5 ? 1 : nm < 3.5 ? 2 : nm < 7.5 ? 5 : 10) * mag;
        ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 0.5; ctx.font = '10px monospace'; ctx.fillStyle = COLORS.axis;
        ctx.textAlign = 'center';
        for (let gx = Math.ceil(x0 / step) * step; gx <= x0 + vx; gx += step) { const c = P(gx, 0).cx; ctx.beginPath(); ctx.moveTo(c, mg.t); ctx.lineTo(c, H - mg.b); ctx.stroke(); ctx.fillText(String(Math.round(gx * 100) / 100), c, H - mg.b + 14); }
        ctx.textAlign = 'right';
        for (let gy = Math.ceil(y0 / step) * step; gy <= y0 + vy; gy += step) { const c = P(0, gy).cy; ctx.beginPath(); ctx.moveTo(mg.l, c); ctx.lineTo(W - mg.r, c); ctx.stroke(); ctx.fillText(String(Math.round(gy * 100) / 100), mg.l - 5, c + 3); }
        ctx.textAlign = 'left';
        const focus = nodeById.get(hoverId != null ? hoverId : pinnedId);
        let fNodes = null, fEdges = null;
        if (focus) {
            fNodes = new Set(); fEdges = new Set();
            const p = pathOf(focus); p.forEach((q) => fNodes.add(q.id)); for (let i = 0; i + 1 < p.length; i++) fEdges.add(p[i].id);
            for (const u of upstreamOf(focus)) { fNodes.add(u.id); fEdges.add(u.id); }
        }
        ctx.save(); ctx.beginPath(); ctx.rect(mg.l, mg.t, pw, ph); ctx.clip();
        const edge = (n, relay) => {
            if (n.to == null || (n.role !== 'direct') !== relay) return;
            const t = nodeById.get(n.to), a = P(n.x, n.y), b = P(t.x, t.y), on = fEdges && fEdges.has(n.id), col = COLORS[n.role];
            ctx.globalAlpha = fEdges ? (on ? 1 : 0.07) : relay ? 0.85 : 0.28;
            ctx.strokeStyle = col; ctx.lineWidth = on ? 3 : n.role === 'stop' ? 2.2 : relay ? 1.4 : 0.8;
            ctx.beginPath(); ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); ctx.stroke();
            if (relay || on) {
                const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx), px = a.cx + (b.cx - a.cx) * 0.6, py = a.cy + (b.cy - a.cy) * 0.6, sz = on ? 7 : 5;
                ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang)); ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5)); ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
            }
            ctx.globalAlpha = 1;
        };
        nodes.forEach((n) => edge(n, false)); nodes.forEach((n) => edge(n, true));
        const rank = { manual: 0, direct: 1, feeder: 2, stop: 3, mint: 4 };
        for (const n of nodes.slice().sort((a, b) => rank[a.role] - rank[b.role])) {
            const { cx, cy } = P(n.x, n.y);
            ctx.globalAlpha = fNodes && !fNodes.has(n.id) ? 0.18 : 1;
            if (n.role === 'mint') {
                ctx.beginPath();
                for (let i = 0; i < 10; i++) { const r = i % 2 ? 5.5 : 12, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
                ctx.closePath(); ctx.fillStyle = COLORS.mint; ctx.fill(); ctx.strokeStyle = COLORS.text; ctx.lineWidth = 1.5; ctx.stroke();
            } else if (n.role === 'stop') {
                ctx.beginPath(); ctx.moveTo(cx, cy - 6.5); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx, cy + 6.5); ctx.lineTo(cx - 6.5, cy); ctx.closePath();
                ctx.fillStyle = COLORS.stop; ctx.fill(); ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 2; ctx.stroke();
            } else if (n.role === 'manual') {
                ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 2 * Math.PI); ctx.fillStyle = COLORS.bg; ctx.fill(); ctx.strokeStyle = COLORS.manual; ctx.lineWidth = 2; ctx.stroke();
            } else {
                ctx.beginPath(); ctx.arc(cx, cy, n.role === 'feeder' ? 4.5 : 3.6, 0, 2 * Math.PI); ctx.fillStyle = COLORS[n.role]; ctx.fill(); ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 1; ctx.stroke();
            }
            if (n.id === hoverId || n.id === pinnedId) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 2 * Math.PI); ctx.strokeStyle = COLORS.hi; ctx.lineWidth = 2.5; ctx.stroke(); }
            ctx.globalAlpha = 1;
        }
        ctx.font = '11px sans-serif';
        for (const n of nodes) {
            if (!(n.role === 'mint' || (fNodes && fNodes.has(n.id)) || (n.role === 'stop' && zoom >= 2.5))) continue;
            const { cx, cy } = P(n.x, n.y), text = n.name.replace(/ Noble$/, '');
            ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.strokeText(text, cx + 10, cy + (n.role === 'mint' ? -9 : 4)); ctx.fillStyle = COLORS.text; ctx.fillText(text, cx + 10, cy + (n.role === 'mint' ? -9 : 4));
        }
        ctx.restore();
    }
    (function mapEvents() {
        const canvas = $('dlvp_map'), tip = $('dlvp_tip');
        const pos = (e) => { const r = canvas.getBoundingClientRect(); return { mx: (e.clientX - r.left) * (canvas.width / r.width), my: (e.clientY - r.top) * (canvas.height / r.height) }; };
        const nearest = (mx, my) => { const t = canvas._t; if (!t) return null; let best = null, bd = 16; for (const n of nodes) { const { cx, cy } = t.P(n.x, n.y), d = Math.hypot(mx - cx, my - cy); if (d < bd) { bd = d; best = n; } } return best; };
        let drag = false, moved = false, sx = 0, sy = 0, px = 0, py = 0;
        canvas.addEventListener('mousemove', (e) => {
            if (drag) return;
            const { mx, my } = pos(e), n = nearest(mx, my), id = n ? n.id : null;
            if (id !== hoverId) { hoverId = id; drawMap(); updateDetail(); }
            if (n) {
                const w = canvas.parentElement.getBoundingClientRect();
                tip.style.display = 'block'; tip.style.left = e.clientX - w.left + 14 + 'px'; tip.style.top = e.clientY - w.top - 8 + 'px';
                tip.textContent = n.name + ' (' + n.x + '|' + n.y + ') - ' + ROLE_LABEL[n.role];
            } else tip.style.display = 'none';
        });
        canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; if (hoverId != null) { hoverId = null; drawMap(); updateDetail(); } });
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(20, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); drawMap(); }, { passive: false });
        canvas.addEventListener('mousedown', (e) => { drag = true; moved = false; sx = e.clientX; sy = e.clientY; px = panX; py = panY; });
        window.addEventListener('mousemove', (e) => {
            if (!drag || !canvas._t) return;
            if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 4) moved = true;
            if (!moved) return;
            const k = canvas.width / canvas.getBoundingClientRect().width;
            panX = px - ((e.clientX - sx) * k) / canvas._t.scale; panY = py - ((e.clientY - sy) * k) / canvas._t.scale; drawMap();
        });
        window.addEventListener('mouseup', (e) => {
            if (!drag) return;
            drag = false;
            if (!moved && e.target === canvas) { const { mx, my } = pos(e), n = nearest(mx, my); pinnedId = n ? (pinnedId === n.id ? null : n.id) : null; drawMap(); updateDetail(); }
        });
        canvas.addEventListener('dblclick', (e) => { e.preventDefault(); zoom = 1; panX = 0; panY = 0; drawMap(); });
    })();

    // ------------------------------------------------------------------ wiring
    $('dlvp_add').addEventListener('click', () => addRow('', ''));
    $('dlvp_calc').addEventListener('click', calculate);
    $('dlvp_go').addEventListener('click', createNext);
    $('dlvp_check').addEventListener('click', checkResult);
    // Enter creates a route only while the "Create next route" button itself has the focus, so Enter anywhere
    // else (the game page, a dropdown, another button) never sends anything. Holding it repeats, one at a time.
    root.addEventListener('keydown', (e) => {
        const go = $('dlvp_go');
        if (e.key !== 'Enter' || e.target !== go || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault();
        if (!go.disabled) go.click();
    });
    // "Copy" beside each coordinate list.
    root.addEventListener('click', (e) => {
        const b = e.target;
        if (!b.classList || !b.classList.contains('dlvp-copy')) return;
        const box = $(b.getAttribute('data-for'));
        const done = () => { b.value = 'Copied'; setTimeout(() => { b.value = 'Copy'; }, 1200); };
        box.focus(); box.select();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(done, () => {});
        else { try { if (document.execCommand('copy')) done(); } catch (err) { /* the text stays selected for Ctrl+C */ } }
    });
    // Closing stops the work in hand: the request already on its way finishes, nothing further is sent.
    $('dlvp_close').addEventListener('click', (e) => { e.preventDefault(); cancelled = true; root.style.display = 'none'; });
    window.__dlvPlanner = { show: () => { cancelled = false; root.style.display = 'flex'; if (limiter.halted) onHalt(); }, planNetwork, maxLevelStats, bonusFactor };

    // ------------------------------------------------------------------ start: read villages, groups and world speed
    (async function init() {
        if (limiter.halted) { msg(''); return onHalt(); }     // another delivery script on this page already stopped
        try {
            const w = await fetchWorld();
            if (w) { world = w; $('dlvp_mpf').value = w.mpf; }
            const mpf = w ? w.mpf : null;
            const all = await fetchOverview(0, 'your village list');
            mines = await fetchMines();
            await restoreGroup();
            allVillages = all.villages.sort((a, b) => a.name.localeCompare(b.name));
            groups = all.groups;
            // Mine production bonus: what you saved, else what the village you are in really produces compared with
            // its mine level (minus its own share if it is a production bonus village), else 20%.
            const here = game_data.village || {}, hereLevel = here.buildings ? +here.buildings.wood : 0, hereRow = allVillages.find((v) => v.id === here.id);
            const seen = hereLevel > 0 && here.wood_prod > 0 ? Math.round(((here.wood_prod * 3600) / mineRate(hereLevel, world) - 1 - (hereRow ? hereRow.prodBonus[0] : 0)) * 100) : null;
            if (saved.prodBonus >= 0) $('dlvp_prodbonus').value = saved.prodBonus;
            else if (seen != null && seen >= 0 && seen <= 300) $('dlvp_prodbonus').value = seen;
            if (saved.packs) $('dlvp_packs').value = saved.packs;
            if (saved.split === 'coin') root.querySelector('input[name="dlvp_split"][value="coin"]').checked = true;
            if (saved.maxRoutes) $('dlvp_max').value = saved.maxRoutes;
            if (saved.sleep >= 0 && saved.sleep < 24) $('dlvp_sleep').value = saved.sleep;
            if (saved.pullEvery > 0) $('dlvp_pull').value = saved.pullEvery;
            if (saved.assume === false) $('dlvp_assume').checked = false;
            const ids = new Set(allVillages.map((v) => String(v.id))), gids = new Set(groups.map((g) => g.id));
            const rows = (saved.rows || []).filter((r) => ids.has(String(r.mint)) && gids.has(String(r.group)));
            if (rows.length) rows.forEach((r) => addRow(r.mint, r.group));
            else {
                const mints = allVillages.filter((v) => /mint/i.test(v.name));
                if (mints.length) mints.forEach((v) => addRow(v.id, guessGroup(v.name)));
                else addRow('', '');
            }
            ready = true; lock();
            const withMines = allVillages.filter((v) => mines.has(v.id)).length;
            msg(allVillages.length + ' villages and ' + (groups.length - 1) + ' groups read. ' +
                (withMines === allVillages.length ? 'Mine levels read for all of them.' : withMines ? 'Mine levels read for ' + withMines + '; the rest are taken as level 30.' : 'Mine levels could not be read, so level 30 is assumed.') +
                (mpf ? '' : ' Enter the merchant minutes per field.'), !mpf);
        } catch (e) {
            if (e.halt) msg('');
            else msg(e.cancel ? 'Closed before your villages were read. Refresh the page and run the script again.' : e.message, true);
        }
    })();
})();
