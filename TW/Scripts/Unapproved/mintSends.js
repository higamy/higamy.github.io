/*
 * Mint Sends
 *
 * One-off sends (the market's "request resources") for a mint, in two modes:
 *
 *   Before the mint (the evening before, say): moves the resources held far from each mint into the villages nearest
 *   it, up to a fill level you set. When the flag booster starts, the stock is close to the mint and the far villages
 *   are empty, with room for resource packs. The mint villages receive too; keep the autominter OFF until the flag
 *   booster starts (or untick "Mints receive too"), since anything minted before then costs the normal price.
 *
 *   During the mint: gets as much as possible into the mints before the flag booster ends. You give the end time and
 *   how often you will run the script. Every village sends what its merchants at home can carry to its mint, if it
 *   arrives in time; villages that could not get everything there in time on their own (far out, a lot in stock,
 *   packs still to come) send that part to a nearer village with merchants to spare, which forwards it on a later run.
 *
 * How to use
 *   1. Run on any in-game page (desktop layout, premium); on the map screen the plan is also drawn on the game map.
 *   2. Pick each mint village and the group of villages around it, the mode and its settings.
 *   3. Click "Plan next wave". It reads what every village holds now, its merchants at home and what is already on
 *      its way, and plans one wave of sends with the merchants that are at home.
 *   4. Click "Send next request" once per receiving village (one request pulls from all of its senders). The button
 *      keeps focus, so holding Enter keeps sending, at least 200 ms apart.
 *   5. Plan the next wave when the merchants are back (before the mint) or at the next run (during the mint).
 *
 * If any request fails, everything stops until the page is refreshed.
 */
(function () {
    'use strict';

    if (window.__mintSends && window.__mintSends.show) { window.__mintSends.show(); return; }
    if (typeof game_data === 'undefined' || !game_data.csrf) {
        alert('Run this on a Tribal Wars game page while logged in.');
        return;
    }

    // ------------------------------------------------------------------ settings
    const MIN_GAP_MS = 200;         // the game rejects requests that are closer together than this
    const REQUEST_GAP_MS = 250;     // pause between requests; anything below 200 is raised to 200
    const ANSWER_TIMEOUT_MS = window.__pmstAnswerMs || 20000;   // a send with no answer in this time counts as failed
    const FAR_FIELDS = 12;          // "far" in the summary: more than this many fields from the mint
    const RINGS = [0, 3, 6, 9, 12, 15, 18];
    const GAP_MS = Math.max(MIN_GAP_MS, REQUEST_GAP_MS);
    const STORE_KEY = 'pmst_' + (game_data.world || 'world');
    const PLANNER_KEY = 'dlvp_' + (game_data.world || 'world');   // shared with the delivery planner: world settings, mine levels, mint rows

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const fmt = (n) => Number(Math.round(n)).toLocaleString('en-GB');
    const millions = (n) => (n / 1e6).toFixed(1) + 'M';
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // The game's clock (server time, as shown on every game page), else this computer's
    function serverNow() {
        const t = document.querySelector('#serverTime'), d = document.querySelector('#serverDate');
        const tm = t && /(\d{1,2}):(\d{2}):(\d{2})/.exec(t.textContent), dm = d && /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d.textContent);
        return tm && dm ? new Date(+dm[3], +dm[2] - 1, +dm[1], +tm[1], +tm[2], +tm[3]) : new Date();
    }
    const clock = (min) => { const d = new Date(serverNow().getTime() + min * 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

    // ------------------------------------------------------------------ requests (never closer than GAP_MS)
    // One queue for the whole page, shared with the delivery scripts: requests go out one at a time, and each one
    // starts at least GAP_MS after the previous one has finished.
    const limiter = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    const AFTER_STOP = 'No more requests will be sent. Refresh the page and run the script again.';
    // None of these words appear in a normal overview page, so any of them means a bot check.
    const looksLikeBotCheck = (html) => /bot[_-]?protect|bot_check|botprotection|captcha/i.test(html);
    let onHalt = () => {};          // replaced once the interface exists
    let cancelled = false;          // true while the window is closed: nothing is sent for it

    // ANY failed request ends everything. The reason is kept on the shared queue, so every delivery script open
    // in this page stops as well, and nothing is sent again until the page is refreshed.
    function halt(reason) {
        if (!limiter.halted) limiter.halted = reason || 'A request failed.';
        onHalt();
        const e = new Error(limiter.halted);
        e.halt = true;
        return e;
    }
    function queued(run) {
        const result = limiter.tail.then(async () => {
            if (limiter.halted) throw halt();
            for (let wait; (wait = limiter.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (limiter.halted) throw halt();
            if (cancelled) { const c = new Error('Cancelled: the window was closed.'); c.cancel = true; throw c; }
            try { return await run(); } finally { limiter.last = Date.now(); }
        });
        limiter.tail = result.catch(() => {});
        return result;
    }
    // `doing` finishes the sentence "... while <doing>" that the user sees if the request fails.
    // `isPage` is false for the world settings (XML, not a game page), which are not searched for a bot check.
    function gameRequest(url, options, doing, isPage) {
        return queued(async () => {
            let res, text;
            try {
                res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                text = await res.text();
            } catch (e) {
                throw halt('Network error while ' + doing + ' (' + (e && e.message ? e.message : e) + ').');
            }
            if (!res.ok) throw halt('The game answered HTTP ' + res.status + ' while ' + doing + '.');
            if (isPage !== false && looksLikeBotCheck(text)) throw halt('Bot protection appeared while ' + doing + '.');
            return { res, text };
        });
    }
    // "Request resources" for one village from several of yours: the market's call function, sent through the game's
    // own TribalWars.post, with the same fields as the approved Resource Balancer (resource[<from id>][wood|stone|iron]).
    function requestResources(targetId, data, doing) {
        return queued(async () => {
            let answer;
            try {
                answer = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('no answer within ' + ANSWER_TIMEOUT_MS / 1000 + ' seconds; bot protection may have appeared')), ANSWER_TIMEOUT_MS);
                    const done = (f) => (x) => { clearTimeout(timer); f(x); };
                    try {
                        TribalWars.post('market', { village: targetId, ajaxaction: 'call', h: game_data.csrf }, data,
                            done(resolve), done((err) => reject(new Error('the game refused it' + (err && (err.error || err.message) ? ': "' + (err.error || err.message) + '"' : typeof err === 'string' && err ? ': "' + err + '"' : '')))));
                    } catch (e) { clearTimeout(timer); reject(e); }
                });
            } catch (e) {
                throw halt('Request failed while ' + doing + ' (' + (e && e.message ? e.message : e) + ').');
            }
            if (answer && answer.error) throw halt('The game refused the request while ' + doing + ': "' + answer.error + '"');
            return answer;
        });
    }
    const canSend = () => typeof TribalWars !== 'undefined' && TribalWars && typeof TribalWars.post === 'function';
    const toDoc = (html) => new DOMParser().parseFromString(html, 'text/html');
    const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;
    const coordOf = (v) => v.x + '|' + v.y;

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
    // Rows of the production overview (desktop layout): stock, warehouse, merchants at home / in all, bonus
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
            const mm = market ? market.textContent.split('/') : ['0', '0'];
            villages.push({
                id: toInt(label.getAttribute('data-id')),
                name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K\d+\s*$/, ''),
                x: +m[1], y: +m[2],
                capacity: toInt(row.cells[4] ? row.cells[4].textContent : 0),
                home: toInt(mm[0]), merchants: toInt(mm[1]),
                stock: [held('wood'), held('stone'), held('iron')],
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
    // World settings (interface.php?func=get_config): speed and base mine production. Read once per world (shared
    // with the delivery planner).
    async function fetchWorld() {
        try { const c = JSON.parse(localStorage.getItem(PLANNER_KEY + '_world') || 'null'); if (c && c.speed > 0) return c; } catch (e) { /* read it again */ }
        const { text } = await gameRequest('/interface.php?func=get_config', null, 'reading the world settings', false);
        if (!/<config[\s>]/.test(text)) throw halt('The world settings did not come back as expected (another page was returned).');
        const num = (tag) => { const m = text.match(new RegExp('<' + tag + '>\\s*([\\d.]+)\\s*</' + tag + '>')); return m ? +m[1] : null; };
        const speed = num('speed');
        if (!(speed > 0)) return null;
        const world = { speed, baseProd: num('base_production') || 30, mpf: Math.round((6 / speed) * 1000) / 1000 };   // merchants: 6 minutes per field at speed 1
        localStorage.setItem(PLANNER_KEY + '_world', JSON.stringify(world));
        return world;
    }
    // What one mine produces per hour: base x 1.163118^(level - 1) x world speed (level 30 = 2,400 at speed 1).
    const MINE_GROWTH = 1.163118;
    const mineRate = (level, world) => (level > 0 ? world.baseProd * Math.pow(MINE_GROWTH, level - 1) : 5) * world.speed;
    // Mine levels per village, from the buildings overview (layout checked against a saved copy): cells like
    // <td class="upgrade_building b_wood">30</td>, or the column under the building's header as a second way in.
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
    // One request, kept for 12 hours and shared with the delivery planner. A page that arrives but cannot be read
    // just means level 30 is assumed.
    async function fetchMines() {
        const cacheKey = PLANNER_KEY + '_mines2';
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
        const headRow = doc.querySelector('#buildings_table tr'), count = headRow && /\((\d+)\)/.exec(headRow.textContent);
        const pages = doc.querySelectorAll('.paged-nav-item').length;
        if (count && mines.size < +count[1] && pages > 0) {
            for (let p = 0; p < pages + 1 && mines.size < +count[1]; p++) parseMines(await read(p, doing + ' (page ' + (p + 1) + ')')).forEach((v, k) => mines.set(k, v));
        }
        if (mines.size) { const levels = {}; mines.forEach((v, k) => { levels[k] = v; }); localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), levels })); }
        return mines;
    }
    // Transports on their way to your villages (Overviews > Transports > Incoming). The layout is the one the approved
    // Resource Balancer reads (destination in the 5th cell, amounts after the resource icons); it has NOT been checked
    // against a saved copy of the page. Rows that cannot be read are counted and shown, and the script also keeps
    // its own record of what it sent, so a page that cannot be read does not lead to overfilled villages.
    function amountOf(row, type) {
        const icon = row.querySelector('.' + type);
        if (!icon || !icon.parentElement) return 0;
        const box = icon.parentElement;
        if (box.querySelectorAll('.wood, .stone, .iron').length <= 1) return toInt(box.textContent);
        let txt = '';                                            // several resources in one cell: read up to the next icon
        for (let n = icon.nextSibling; n; n = n.nextSibling) {
            if (n.nodeType === 1 && n.matches && n.matches('.wood, .stone, .iron')) break;
            txt += n.textContent;
        }
        return toInt(txt);
    }
    function parseIncoming(doc) {
        const rows = [];
        let unread = 0;
        for (const row of doc.querySelectorAll('.row_a, .row_b')) {
            if (row.closest('#production_table, #buildings_table')) continue;
            const res = ['wood', 'stone', 'iron'].map((t) => amountOf(row, t));
            let m = row.children[4] && /(\d{1,3})\|(\d{1,3})/.exec(row.children[4].textContent);
            if (!m) { const all = [...row.textContent.matchAll(/(\d{1,3})\|(\d{1,3})/g)]; m = all.length ? all[all.length - 1] : null; }
            if (!m) { unread++; continue; }
            rows.push({ to: m[1] + '|' + m[2], res, sig: row.textContent.replace(/\s+/g, ' ').trim() });
        }
        return { rows, unread };
    }
    async function fetchIncoming() {
        const doing = 'reading the transports on their way';
        const base = game_data.link_base_pure + 'overview_villages&mode=trader&type=inc&group=0';
        const read = async (page, what) => {
            const doc = toDoc((await gameRequest(base + '&page=' + page, null, what)).text);
            if (!doc.querySelector('.group-menu-item') && !doc.querySelector('.row_a, .row_b')) throw halt('The transports overview did not come back while ' + what + ' (logged out, or no premium?).');
            return doc;
        };
        groupsLeft.push('0');
        const seen = new Map();
        let unread = 0;
        const take = (doc) => { const r = parseIncoming(doc); unread += r.unread; r.rows.forEach((x) => seen.set(x.sig, x)); };
        const first = await read(-1, doing);
        take(first);
        const pages = first.querySelectorAll('.paged-nav-item').length;   // the list may be split into pages: read them all
        for (let p = 0; p < pages; p++) take(await read(p, doing + ' (page ' + (p + 1) + ')'));
        const byCoord = new Map();
        for (const x of seen.values()) {
            if (!byCoord.has(x.to)) byCoord.set(x.to, [0, 0, 0]);
            x.res.forEach((a, i) => { byCoord.get(x.to)[i] += a; });
        }
        return { byCoord, count: seen.size, unread };
    }
    // The script's own record of what it sent and when it arrives (kept until then)
    const sentKey = STORE_KEY + '_sent';
    const readSent = () => { try { return (JSON.parse(localStorage.getItem(sentKey) || '[]') || []).filter((s) => s.arrive > Date.now()); } catch (e) { return []; } };
    const writeSent = (list) => { try { localStorage.setItem(sentKey, JSON.stringify(list.filter((s) => s.arrive > Date.now()))); } catch (e) { /* only a backup */ } };

    // >>> STAGING CORE (pure functions, no page access)

    /*
     * One wave of pre-mint sends: move resources from the villages furthest from their mint into the villages nearest it,
     * using only merchants that are at home now. Run it again when the merchants are back for the next wave.
     *
     * villages: [{id, name, x, y, mint (index into mints), cap (warehouse per resource), stock [w,c,i], home (merchants at home),
     *             incoming [w,c,i] (on its way to the village now; optional), prodBy [w,c,i] per hour (optional),
     *             isMint (true for the mint village itself: it only ever receives, at distance 0)}]
     * mints:    [{id, name, x, y}]
     * opt:      target  - % of warehouse a receiving village may be filled to (counting what it holds, what is on its way and
     *                     what its mines add before the mint starts)
     *           keep    - % of warehouse a sending village keeps
     *           minSave - a send must bring the resources at least this many fields nearer the mint
     *           hours   - hours until the mint starts (mine output of receivers until then is kept free)
     *           mpf     - merchant minutes per field (for travel times only)
     *           mintReceives - false keeps the mint villages out (needed if the autominter is on)
     *
     * Which villages send and which receive does not depend on who sends to whom: every unit moved is worth
     * (its sender's distance to the mint) - (its receiver's distance). So the amounts are fixed first, by pairing the
     * furthest senders with the nearest room (optimal for that measure), and then each sender is matched to the
     * receivers nearest to IT, so merchants come back as soon as possible for the next wave.
     */
    function planStaging(villages, mints, opt) {
        const o = Object.assign({ target: 80, keep: 0, minSave: 2, hours: 0, mpf: 3, mintReceives: true }, opt || {});
        const R = [0, 1, 2];
        const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        const sum = (a) => a[0] + a[1] + a[2];
        const V = villages.map((v, idx) => {
            const inc = v.incoming || [0, 0, 0], prod = v.prodBy || [0, 0, 0];
            const level = R.map((r) => v.stock[r] + inc[r] + prod[r] * o.hours);
            const closed = v.isMint && !o.mintReceives;
            return Object.assign({}, v, {
                idx, dm: v.isMint ? 0 : D(v, mints[v.mint]), level,
                room: R.map((r) => (closed ? 0 : Math.max(0, Math.floor((o.target / 100) * v.cap - level[r])))),
                avail: R.map((r) => (v.isMint ? 0 : Math.max(0, v.stock[r] - Math.ceil((o.keep / 100) * v.cap)))),
                merLeft: v.home, sent: [0, 0, 0], got: [0, 0, 0], role: '',
            });
        });
        const sends = new Map();                                                  // "from>to" -> send
        const addSend = (s, t, x) => {
            const k = s.idx + '>' + t.idx;
            if (!sends.has(k)) sends.set(k, { from: s, to: t, res: [0, 0, 0], hop: D(s, t) });
            const e = sends.get(k);
            R.forEach((r) => { e.res[r] += x[r]; s.avail[r] -= x[r]; s.sent[r] += x[r]; t.room[r] -= x[r]; t.got[r] += x[r]; });
            s.merLeft -= Math.ceil(sum(x) / 1000);
        };
        for (let round = 0; round < 4; round++) {
            let moved = 0;
            for (let k = 0; k < mints.length; k++) {
                const G = V.filter((v) => v.mint === k);
                // 0. Each sender's merchants, shared between the resources in proportion to what it has of each.
                const capR = new Map();
                for (const v of G) {
                    const a = sum(v.avail), total = Math.min(v.merLeft * 1000, a);
                    if (total > 0) capR.set(v, R.map((r) => (total * v.avail[r]) / a));
                }
                // 1. How much of each resource each village sends or takes: for each resource on its own, the furthest
                //    senders against the nearest room, as long as a send brings it at least minSave fields nearer.
                const give = new Map(), take = new Map();
                const add = (m, v, r, q) => { if (!m.has(v)) m.set(v, [0, 0, 0]); m.get(v)[r] += q; };
                for (const r of R) {
                    const senders = [...capR.keys()].filter((v) => capR.get(v)[r] >= 1).sort((a, b) => b.dm - a.dm);
                    const receivers = G.filter((v) => v.room[r] >= 1).sort((a, b) => a.dm - b.dm);
                    for (let i = 0, j = 0, gs = -1, tr = -1; i < senders.length && j < receivers.length;) {
                        const s = senders[i], t = receivers[j];
                        if (s === t || s.dm - t.dm < o.minSave) break;
                        if (gs < 0) gs = capR.get(s)[r];
                        if (tr < 0) tr = t.room[r];
                        const q = Math.min(gs, tr);
                        add(give, s, r, q); add(take, t, r, q);
                        gs -= q; tr -= q;
                        if (gs <= 1e-6) { i++; gs = -1; }
                        if (tr <= 1e-6) { j++; tr = -1; }
                    }
                }
                // 2. Who sends to whom: the most restricted senders first (nearest the mint), each to the receivers
                //    nearest to IT. Any order is feasible here, because a nearer sender's possible receivers are also
                //    possible receivers for every sender further out.
                for (const s of [...give.keys()].sort((a, b) => a.dm - b.dm)) {
                    const g = give.get(s);
                    const options = [...take.keys()].filter((t) => s.dm - t.dm >= o.minSave && R.some((r) => g[r] >= 1 && take.get(t)[r] >= 1)).sort((a, b) => D(s, a) - D(s, b));
                    for (const t of options) {
                        const tk = take.get(t);
                        let x = R.map((r) => Math.floor(Math.min(g[r], tk[r], s.avail[r], t.room[r])));
                        let q = sum(x);
                        const cap = s.merLeft * 1000;
                        const last = Math.ceil(sum(g)) <= q && q <= cap;               // everything this sender has left to give
                        let want = Math.min(q, cap);
                        if (!last) want = Math.floor(want / 1000) * 1000;           // whole merchants, except for the very last bit
                        if (want <= 0) continue;
                        if (want < q) {                                             // scale the three down to `want`
                            const y = R.map((r) => Math.floor((want * x[r]) / q));
                            for (let r = 0, left = want - sum(y); left > 0; r = (r + 1) % 3) { if (y[r] < x[r]) { y[r]++; left--; } }
                            x = y; q = want;
                        }
                        if (q < 1000 && q < sum(s.avail)) continue;                 // not worth a merchant
                        addSend(s, t, x);
                        R.forEach((r) => { g[r] = Math.max(0, g[r] - x[r]); tk[r] = Math.max(0, tk[r] - x[r]); });
                        moved += q;
                        if (s.merLeft <= 0 || sum(g) < 1) break;
                    }
                }
            }
            if (!moved) break;
        }
        V.forEach((v) => { v.role = sum(v.sent) > 0 ? (sum(v.got) > 0 ? 'both' : 'sender') : sum(v.got) > 0 ? 'receiver' : ''; });
        const list = [...sends.values()].map((e) => ({
            from: e.from, to: e.to, wood: e.res[0], clay: e.res[1], iron: e.res[2], total: sum(e.res), merchants: Math.ceil(sum(e.res) / 1000),
            hop: e.hop, saved: e.from.dm - e.to.dm, arriveMin: Math.round(e.hop * o.mpf), backMin: Math.round(2 * e.hop * o.mpf),
        })).sort((a, b) => b.total - a.total);
        // Measures: average distance to the mint of what the villages hold, before and after this wave
        const held = (v, after) => sum(v.stock) + (after ? sum(v.got) - sum(v.sent) : 0);
        const meanDist = (after) => { let a = 0, b = 0; for (const v of V) { a += held(v, after) * v.dm; b += held(v, after); } return b ? a / b : 0; };
        const beyond = (f, after) => V.filter((v) => v.dm > f).reduce((s, v) => s + held(v, after), 0);
        return {
            sends: list, villages: V,
            stats: {
                moved: list.reduce((s, e) => s + e.total, 0), merchants: list.reduce((s, e) => s + e.merchants, 0),
                senders: V.filter((v) => v.role === 'sender' || v.role === 'both').length, receivers: V.filter((v) => v.role === 'receiver' || v.role === 'both').length,
                loadFields: list.reduce((s, e) => s + (e.total / 1000) * e.saved, 0),
                meanBefore: meanDist(false), meanAfter: meanDist(true),
                slowestBackMin: list.length ? Math.max(...list.map((e) => e.backMin)) : 0,
                beyond: (f) => [beyond(f, false), beyond(f, true)],
            },
        };
    }

    /*
     * One wave of sends DURING the mint: get as much as possible into the mints before the flag booster ends.
     *
     * villages: as for planStaging (the mints in the list with isMint; they only receive), plus merchants (in all).
     * opt:      minutesLeft - minutes until the flag booster ends
     *           every       - minutes between runs of the script (merchants that are back wait for the next run)
     *           packsPct    - % of warehouse still to come from resource packs before the end, spread evenly
     *           relayFill   - % of warehouse a relay village may be filled to (counting what is on its way)
     *           keep        - % of warehouse a sending village keeps
     *           minSave, detour - a relay must be at least minSave fields nearer the mint, and the way through it at
     *                         most `detour` times the straight line
     *
     * Every village sends what its merchants at home can carry to its mint, if it arrives before the end. A village
     * that cannot get everything it will hold there in time on its own (far out, a lot in stock, packs still to come)
     * instead sends what it would otherwise not get there to a nearer village that has merchants to spare over the time
     * left. The shorter trip brings its merchants back sooner, and the nearer village forwards it on a later run.
     */
    function planMint(villages, mints, opt) {
        const o = Object.assign({ minutesLeft: 24 * 60, every: 30, mpf: 3, keep: 0, packsPct: 0, relayFill: 80, minSave: 2, detour: 1.15 }, opt || {});
        const R = [0, 1, 2], T = o.minutesLeft;
        const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        const sum = (a) => a[0] + a[1] + a[2];
        // A round trip, then the merchants wait for the next run of the script.
        const cycleOf = (oneWay) => Math.max(o.every, Math.ceil((2 * oneWay) / o.every) * o.every);
        // What a village can carry to somewhere `oneWay` minutes away so that it arrives within `until` minutes:
        // its merchants at home now, then all of its merchants once per cycle.
        const carry = (v, oneWay, until) => {
            const last = until - oneWay;
            if (last < 0) return 0;
            return v.home * 1000 + Math.floor(last / cycleOf(oneWay)) * (v.merchants || v.home) * 1000;
        };
        const V = villages.map((v, idx) => {
            const dm = v.isMint ? 0 : D(v, mints[v.mint]), oneWay = dm * o.mpf, last = T - oneWay;
            const inc = v.incoming || [0, 0, 0], prod = v.prodBy || [0, 0, 0];
            const window = Math.max(0, last);                                         // minutes in which a send still arrives in time
            const load = sum(v.stock) + sum(inc) + (sum(prod) * window) / 60 + (o.packsPct / 100) * 3 * v.cap * (T > 0 ? window / T : 0);
            const cap = v.isMint ? 0 : carry(v, oneWay, T);
            return Object.assign({}, v, {
                idx, dm, oneWay, last, load, cap,
                spare: v.isMint ? 0 : Math.max(0, cap - load), excess: v.isMint ? 0 : Math.max(0, load - cap),
                avail: R.map((r) => (v.isMint ? 0 : Math.max(0, v.stock[r] - Math.ceil((o.keep / 100) * v.cap)))),
                room: R.map((r) => Math.max(0, Math.floor((o.relayFill / 100) * v.cap - v.stock[r] - inc[r]))),
                merLeft: v.home, sent: [0, 0, 0], got: [0, 0, 0], role: '',
            });
        });
        // The mint of each group: from the list if it is there, else a stand-in that only receives
        const mintTarget = new Map(V.filter((v) => v.isMint).map((v) => [v.mint, v]));
        mints.forEach((m, k) => { if (!mintTarget.has(k)) mintTarget.set(k, Object.assign({}, m, { idx: 'm' + k, mint: k, isMint: true, dm: 0, sent: [0, 0, 0], got: [0, 0, 0], room: [Infinity, Infinity, Infinity] })); });
        const sends = new Map();
        const addSend = (s, t, x) => {
            const k = s.idx + '>' + t.idx;
            if (!sends.has(k)) sends.set(k, { from: s, to: t, res: [0, 0, 0], hop: D(s, t) });
            const e = sends.get(k);
            R.forEach((r) => { e.res[r] += x[r]; s.avail[r] -= x[r]; s.sent[r] += x[r]; t.got[r] += x[r]; if (!t.isMint) t.room[r] -= x[r]; });
            s.merLeft -= Math.ceil(sum(x) / 1000);
        };
        // Up to q of what s has, in proportion to its stock (so it empties evenly), within the receiver's room
        const split = (s, q, room) => {
            const c = R.map((r) => Math.floor(room ? Math.min(s.avail[r], room[r]) : s.avail[r])), tot = sum(c);
            if (tot <= q) return c;
            const x = R.map((r) => Math.floor((q * c[r]) / tot));
            for (let r = 0, left = q - sum(x); left > 0; r = (r + 1) % 3) { if (x[r] < c[r]) { x[r]++; left--; } }
            return x;
        };
        // Whole merchants, except when it is all the village has
        const whole = (s, q) => (q >= sum(s.avail) ? q : Math.floor(q / 1000) * 1000);

        // 1. Villages that cannot get all they will hold to the mint in time send what would be left over to a relay
        //    with merchants to spare: the most stuck first, each to the relays nearest to it.
        const spareLeft = new Map(V.filter((v) => v.spare >= 1000).map((v) => [v, v.spare]));
        const stuck = V.filter((v) => !v.isMint && v.excess > 0 && v.merLeft > 0 && sum(v.avail) > 0).sort((a, b) => b.excess - a.excess || b.dm - a.dm);
        for (const s of stuck) {
            let want = Math.min(s.excess, s.merLeft * 1000, sum(s.avail));
            const options = [...spareLeft.keys()].filter((u) => u !== s && u.mint === s.mint && u.dm <= s.dm - o.minSave && D(s, u) + u.dm <= o.detour * s.dm
                && D(s, u) * o.mpf + o.every <= u.last).sort((a, b) => D(s, a) - D(s, b));
            for (const u of options) {
                if (want < 1000 && want < sum(s.avail)) break;
                const fits = sum(R.map((r) => Math.min(s.avail[r], u.room[r])));
                const q = whole(s, Math.min(want, spareLeft.get(u), s.merLeft * 1000, fits));
                if (q <= 0) continue;
                const x = split(s, q, u.room);
                if (sum(x) <= 0) continue;
                addSend(s, u, x);
                spareLeft.set(u, spareLeft.get(u) - sum(x));
                want -= sum(x);
            }
        }
        // 2. Everything else the merchants at home can carry goes to the mint, if it arrives before the end.
        let tooLate = 0;
        for (const s of V) {
            if (s.isMint || sum(s.avail) <= 0) continue;
            if (s.last < 0) { tooLate += sum(s.avail); continue; }
            if (s.merLeft <= 0) continue;
            const q = whole(s, Math.min(s.merLeft * 1000, sum(s.avail)));
            if (q > 0) addSend(s, mintTarget.get(s.mint), split(s, q, null));
        }
        V.forEach((v) => { v.role = sum(v.sent) > 0 ? (sum(v.got) > 0 ? 'both' : 'sender') : sum(v.got) > 0 ? 'receiver' : ''; });
        const list = [...sends.values()].map((e) => ({
            from: e.from, to: e.to, wood: e.res[0], clay: e.res[1], iron: e.res[2], total: sum(e.res), merchants: Math.ceil(sum(e.res) / 1000),
            hop: e.hop, saved: e.from.dm - e.to.dm, arriveMin: Math.round(e.hop * o.mpf), backMin: Math.round(2 * e.hop * o.mpf),
        })).sort((a, b) => b.total - a.total);
        const nonMint = V.filter((v) => !v.isMint);
        const totalExcess = nonMint.reduce((s, v) => s + v.excess, 0), totalSpare = nonMint.reduce((s, v) => s + v.spare, 0);
        return {
            sends: list, villages: V,
            stats: {
                moved: list.reduce((s, e) => s + e.total, 0), merchants: list.reduce((s, e) => s + e.merchants, 0),
                direct: list.filter((e) => e.to.isMint).reduce((s, e) => s + e.total, 0), relayed: list.filter((e) => !e.to.isMint).reduce((s, e) => s + e.total, 0),
                senders: V.filter((v) => v.role === 'sender' || v.role === 'both').length, receivers: new Set(list.map((e) => e.to.idx)).size,
                tooLate,
                // What the villages could get to their mints in time each on its own merchants (no relays), and what is
                // left over that only relays can save
                alone: nonMint.reduce((s, v) => s + Math.min(v.load, v.cap), 0), stuck: totalExcess, spare: totalSpare,
                available: nonMint.reduce((s, v) => s + v.load, 0),
                slowestBackMin: list.length ? Math.max(...list.map((e) => e.backMin)) : 0,
            },
        };
    }
    // <<< STAGING CORE

    // ------------------------------------------------------------------ interface
    const CSS = `
#pmst { position: fixed; top: 20px; left: 20px; right: 20px; bottom: 20px; z-index: 99991; background: #f4e4bc; border: 2px solid #7d510f; border-radius: 6px; box-shadow: 0 6px 30px rgba(0,0,0,.55); font: 13px Verdana, Arial, sans-serif; color: #3e2b0d; display: flex; flex-direction: column; }
#pmst .pm-head { background: #c1a264; padding: 8px 12px; font-weight: bold; font-size: 14px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px 4px 0 0; }
#pmst .pm-head a { color: #3e2b0d; text-decoration: none; font-size: 18px; padding: 0 6px; }
#pmst .pm-body { padding: 12px; overflow: auto; flex: 1; }
#pmst h3 { margin: 16px 0 6px; font-size: 14px; color: #603000; }
#pmst h3:first-child { margin-top: 0; }
#pmst table.pm-t { border-collapse: collapse; background: #fff8e6; }
#pmst table.pm-t th { background: #c1a264; padding: 4px 8px; text-align: left; position: sticky; top: 0; white-space: nowrap; }
#pmst table.pm-t td { padding: 3px 8px; border-bottom: 1px solid #e3d3a6; white-space: nowrap; }
#pmst td.num, #pmst th.num { text-align: right; }
#pmst td.pm-st { min-width: 50px; }
#pmst select, #pmst input[type=number] { padding: 3px; font-size: 13px; }
#pmst select { max-width: 320px; }
#pmst .pm-opts { display: flex; flex-wrap: wrap; gap: 8px 22px; margin: 10px 0; align-items: center; }
#pmst .pm-opts input[type=number] { width: 64px; }
#pmst .pm-msg { margin-left: 10px; }
#pmst .pm-bad { color: #b00000; }
#pmst .pm-stats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
#pmst .pm-stat { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 6px 12px; text-align: center; min-width: 110px; }
#pmst .pm-stat b { display: block; font-size: 17px; color: #603000; }
#pmst .pm-flex { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
#pmst .pm-mapwrap { position: relative; }
#pmst canvas { background: #fff8ee; border: 1px solid #c1a264; border-radius: 4px; display: block; cursor: crosshair; max-width: 100%; }
#pmst .pm-tip { position: absolute; display: none; pointer-events: none; background: #f4e4bc; border: 1px solid #7d510f; border-radius: 3px; padding: 3px 7px; font-size: 12px; white-space: nowrap; z-index: 2; }
#pmst .pm-side { flex: 1; min-width: 330px; max-width: 540px; }
#pmst .pm-legend span { display: inline-flex; align-items: center; gap: 4px; margin: 0 12px 4px 0; }
#pmst .pm-legend svg { width: 16px; height: 16px; }
#pmst .pm-detail { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 8px; min-height: 70px; line-height: 1.5; margin: 6px 0 4px; }
#pmst .pm-bar { background: #fff8e6; border: 1px solid #c1a264; height: 10px; border-radius: 5px; overflow: hidden; margin: 6px 0; }
#pmst .pm-bar div { height: 100%; width: 0; background: #6c9b2d; }
#pmst .pm-log { margin-top: 8px; max-height: 130px; overflow: auto; font: 11px Consolas, monospace; background: #fff8e6; border: 1px solid #c1a264; padding: 4px; }
#pmst .pm-wrap { max-height: 320px; overflow: auto; border: 1px solid #c1a264; display: inline-block; max-width: 100%; }
#pmst tr.pm-done td { background: #dcefc4; }
#pmst tr.pm-next td { background: #ffe9a3; }
#pmst .pm-hint { font-size: 11px; color: #6b5a3a; margin-top: 4px; }
#pmst .pm-halt { background: #b00000; color: #fff; font-weight: bold; padding: 10px 12px; border-radius: 4px; margin-bottom: 12px; line-height: 1.5; position: sticky; top: 0; z-index: 3; }
#pmst input[type=button]:disabled { opacity: .45; cursor: default; }
#pmst .pm-head span.pm-links a { font-size: 12px; margin-left: 10px; text-decoration: underline; }
#pmst .pm-head span.pm-links a#pm_close { font-size: 18px; text-decoration: none; }
#pmst.pm-sidebar { left: auto; width: 500px; max-width: calc(100% - 40px); }
#pmst.pm-sidebar .pm-flex { display: block; }
#pmst.pm-sidebar canvas#pm_map { width: 100%; height: auto; }
#pmst .pm-gm { margin: 4px 0 10px; }
#pmst .pm-mode { margin: 12px 0 4px; display: flex; flex-wrap: wrap; gap: 6px 22px; align-items: center; }
#pmst .pm-mode b:first-child { color: #603000; font-size: 14px; }
#pmst[data-mode="stage"] .pm-mint-only, #pmst[data-mode="mint"] .pm-stage-only { display: none; }
#pmst input[type=datetime-local] { padding: 2px; font-size: 13px; }
`;
    // Roles share the delivery planner's colours: orange sends, green receives, blue does both, grey does neither.
    const COLORS = { sender: '#eb6834', receiver: '#1baf7a', both: '#2a78d6', idle: '#7b6a5c', mint: '#f0c800', bg: '#fff8ee', grid: '#e6dcc3', text: '#3e2b0d', axis: '#8d6e63', hi: '#804000' };
    const ROLE_LABEL = { mint: 'Mint village', sender: 'Sends in this wave', receiver: 'Receives in this wave', both: 'Sends and receives', idle: 'Nothing to do in this wave' };

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'pmst';
    root.innerHTML =
        '<div class="pm-head"><span>Mint sends</span><span class="pm-links"><a href="#" id="pm_layout" title="Switch between a side panel (the game map stays visible) and the full window">Side panel</a><a href="#" id="pm_close" title="Close">&times;</a></span></div>' +
        '<div class="pm-body">' +
        '<div class="pm-halt" id="pm_halt" style="display:none"></div>' +
        '<h3>1. Mint villages and the groups around them</h3>' +
        '<table class="pm-t"><thead><tr><th>Mint village</th><th>Group of villages for that mint</th><th></th></tr></thead><tbody id="pm_rows"></tbody></table>' +
        '<div style="margin-top:6px"><input type="button" class="btn" id="pm_add" value="+ Add mint" disabled></div>' +
        '<div class="pm-mode"><b>2. What to plan</b>' +
        '<label><input type="radio" name="pm_mode" value="stage" checked> <b>Before the mint</b>: move resources into the villages near the mints</label>' +
        '<label><input type="radio" name="pm_mode" value="mint"> <b>During the mint</b>: get as much as possible into the mints before the flag booster ends</label></div>' +
        '<div class="pm-opts">' +
        '<label class="pm-mint-only" title="When the flag booster runs out, in server time (as the game shows it). Only what arrives at a mint before then counts.">Flag booster ends (server time) <input type="datetime-local" id="pm_fbend"></label>' +
        '<label class="pm-mint-only" title="How often you will run this script. Merchants that come back wait until the next run, so this sets how often each village can send.">I will run this every (minutes) <input type="number" id="pm_every" value="30" min="5" step="5"></label>' +
        '<label class="pm-mint-only" title="Resource packs you still expect to use before the flag booster ends, as % of warehouse, spread evenly. Villages that will get more than their merchants can carry send part of it through a nearer village.">Packs still to use (%) <input type="number" id="pm_packs" value="0" min="0" step="10"></label>' +
        '<label class="pm-mint-only" title="A village that forwards for a further one is filled no higher than this, counting what is on its way.">Relay villages fill up to (%) <input type="number" id="pm_relayfill" value="80" min="10" max="100"></label>' +
        '<label class="pm-stage-only" title="No receiving village is filled above this, counting what it holds, what is on its way and what its mines add before the mint starts.">Fill villages near the mint up to (%) <input type="number" id="pm_target" value="80" min="1" max="100"></label>' +
        '<label title="What a sending village keeps at home, as % of its warehouse.">Keep in sending villages (%) <input type="number" id="pm_keep" value="0" min="0" max="100"></label>' +
        '<label title="A send to a village (not a mint) must bring the resources at least this much nearer the mint.">Move at least (fields nearer) <input type="number" id="pm_minsave" value="2" min="0.5" step="0.5"></label>' +
        '<label class="pm-stage-only" title="Room is kept free in receiving villages for what their mines add until then.">Hours until the mint starts <input type="number" id="pm_hours" value="12" min="0" step="0.5"></label>' +
        '<label title="Added to what the mines produce at their level: premium production bonus, flags and the like. Filled in from the village you are in.">Mine production bonus (%) <input type="number" id="pm_prodbonus" value="20" min="0" max="300"></label>' +
        '<label>Merchant minutes per field <input type="number" id="pm_mpf" step="0.01" min="0.01"></label>' +
        '<label class="pm-stage-only" title="The mint villages are the nearest of all, so they are filled first, up to the same level. Only with the autominter OFF: anything minted before the flag booster costs the normal price.">' +
        '<input type="checkbox" id="pm_mintrecv" checked> Mints receive too (autominter off)</label>' +
        '</div>' +
        '<input type="button" class="btn" id="pm_calc" value="Plan next wave" disabled><span class="pm-msg" id="pm_msg">Reading your villages&hellip;</span>' +
        '<div id="pm_result" style="display:none">' +
        '<h3>3. This wave</h3><div class="pm-stats" id="pm_stats"></div><div class="pm-hint" id="pm_incoming"></div>' +
        '<div class="pm-gm"><input type="button" class="btn" id="pm_drawmap" value="Draw on the game map" disabled> <input type="button" class="btn" id="pm_clearmap" value="Clear the game map" disabled>' +
        '<span class="pm-hint" id="pm_gmhint" style="margin-left:8px"></span></div>' +
        '<div class="pm-flex"><div class="pm-mapwrap"><canvas id="pm_map" width="640" height="700"></canvas><div class="pm-tip" id="pm_tip"></div>' +
        '<div class="pm-hint">Hover a village to see its sends. Click to pin. Scroll to zoom, drag to pan, double-click to reset.</div></div>' +
        '<div class="pm-side"><div class="pm-legend" id="pm_legend"></div><div class="pm-detail" id="pm_detail">Hover or click a village for details.</div>' +
        '<h3>4. Send</h3><div id="pm_cstatus"></div><div class="pm-bar"><div id="pm_bar"></div></div><div id="pm_next" style="min-height:34px;margin-bottom:6px"></div>' +
        '<input type="button" class="btn" id="pm_go" value="Send next request" disabled>' +
        '<div class="pm-hint">One request per click: it asks all of one village\'s senders at once. Hold Enter on the button to keep going. At least ' + GAP_MS + ' ms between requests. ' +
        'If any request fails, everything stops until you refresh the page. When the merchants are back, plan the next wave.</div>' +
        '<div class="pm-log" id="pm_log"></div>' +
        '<h3>How full the villages are, by distance from the mint</h3><div class="pm-wrap"><table class="pm-t" id="pm_rings"></table></div></div></div>' +
        '<h3>Requests (one per receiving village)</h3><div class="pm-wrap"><table class="pm-t" id="pm_table"></table></div>' +
        '<h3>Sends</h3><div class="pm-wrap"><table class="pm-t" id="pm_sends"></table></div>' +
        '</div></div>';
    document.body.appendChild(root);
    const $ = (id) => root.querySelector('#' + id);
    const msg = (text, bad) => { $('pm_msg').textContent = text; $('pm_msg').className = 'pm-msg' + (bad ? ' pm-bad' : ''); };
    const log = (text, bad) => { const d = document.createElement('div'); d.textContent = text; if (bad) d.className = 'pm-bad'; $('pm_log').prepend(d); };

    // ------------------------------------------------------------------ drawing the plan on the game map
    // The approach of Map SDK by Thomas "Sass" Ameye (MIT licence, https://shinko-to-kuma.com/scripts/mapSdk.js), the
    // overlay optiMint uses, written into this script so that nothing is loaded from elsewhere: whenever the game draws a
    // map sector, a transparent canvas is laid on it and the plan is drawn there. Map screen only. It sends nothing to
    // the game: the map is reloaded once, when it is first drawn on, and after that the canvases are just redrawn.
    const gameMap = {
        lines: [], labels: [], hooked: false, sectors: new Map(),
        here: () => typeof TWMap !== 'undefined' && !!TWMap && !!TWMap.mapHandler && !!TWMap.map && typeof TWMap.map.pixelByCoord === 'function' && typeof TWMap.reload === 'function',
        hook() {
            if (this.hooked || !this.here()) return false;
            const handler = TWMap.mapHandler, before = handler.spawnSector, self = this;
            handler.spawnSector = function (data, sector) {
                before.call(handler, data, sector);
                try { self.drawSector(sector); self.drawMinimap(); } catch (e) { /* never break the game's own map */ }
            };
            this.hooked = true;
            return true;
        },
        canvasFor(sector, id, w, h, z, mini) {
            let c = document.getElementById(id);
            if (!c) {
                c = document.createElement('canvas');
                c.id = id; c.className = 'pmst-map-canvas'; c.width = w; c.height = h;
                c.style.position = 'absolute'; c.style.zIndex = z; c.style.pointerEvents = 'none';
                sector.appendElement(c, 0, 0);
            }
            this.sectors.set(id, { sector, mini });
            return c;
        },
        drawSector(sector) {
            const m = TWMap.map, c = this.canvasFor(sector, 'pmst_map_' + sector.x + '_' + sector.y, m.scale[0] * m.sectorSize, m.scale[1] * m.sectorSize, 10, false);
            const ctx = c.getContext && c.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, c.width, c.height);
            const s0 = m.pixelByCoord(sector.x, sector.y), tile = TWMap.tileSize || m.scale;
            const P = (x, y) => { const p = m.pixelByCoord(x, y); return [p[0] - s0[0] + tile[0] / 2, p[1] - s0[1] + tile[1] / 2]; };
            ctx.lineCap = 'round';
            for (const l of this.lines) {
                const a = P(l.x1, l.y1), b = P(l.x2, l.y2);
                for (const [col, wd] of [['rgba(0,0,0,0.55)', l.width + 2], [l.color, l.width]]) {
                    ctx.strokeStyle = col; ctx.lineWidth = wd;
                    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
                }
                const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), px = a[0] + (b[0] - a[0]) * 0.65, py = a[1] + (b[1] - a[1]) * 0.65, sz = 5 + 1.5 * l.width;
                ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang)); ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5)); ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath();
                ctx.fillStyle = l.color; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
            }
            const r = Math.min(tile[0], tile[1]) * 0.55;
            ctx.font = 'bold 11px Verdana, Arial, sans-serif'; ctx.textAlign = 'center';
            for (const t of this.labels) {
                const p = P(t.x, t.y);
                ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 2 * Math.PI); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = t.color; ctx.lineWidth = 3; ctx.stroke();
                ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(t.text, p[0], p[1] - r - 3); ctx.fillStyle = '#fff'; ctx.fillText(t.text, p[0], p[1] - r - 3);
            }
        },
        drawMinimap() {
            const mm = TWMap.minimap;
            if (!mm || !mm._loadedSectors) return;
            for (const key in mm._loadedSectors) this.drawMini(mm._loadedSectors[key], key);
        },
        drawMini(sector, key) {
            const c = this.canvasFor(sector, 'pmst_topo_' + key, 250, 250, 11, true), ctx = c.getContext && c.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, 250, 250);
            const P = (x, y) => [(x - sector.x) * 5 + 3, (y - sector.y) * 5 + 3];
            for (const l of this.lines) {
                const a = P(l.x1, l.y1), b = P(l.x2, l.y2);
                ctx.strokeStyle = l.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            }
        },
        // Draws lines and labels; true if drawn. The first time, the map is reloaded once so the visible sectors get a canvas.
        show(lines, labels) {
            if (!this.here()) return false;
            this.lines = lines; this.labels = labels;
            if (this.hook()) TWMap.reload();
            else this.redraw();
            return true;
        },
        clear() { this.lines = []; this.labels = []; if (this.hooked) this.redraw(); },
        redraw() {
            for (const [id, s] of this.sectors) {
                if (!document.getElementById(id)) { this.sectors.delete(id); continue; }
                if (s.mini) this.drawMini(s.sector, id.replace('pmst_topo_', '')); else this.drawSector(s.sector);
            }
        },
    };
    // The plan as lines and labels for the game map: orange planned, green sent, gold into a mint.
    function drawGameMap() {
        if (!plan) return;
        const sentTo = new Set(requests.filter((r) => r.status === 'sent').map((r) => r.to.id));
        const biggest = Math.max(1, ...plan.sends.map((e) => e.total));
        const lines = plan.sends.map((e) => ({ x1: e.from.x, y1: e.from.y, x2: e.to.x, y2: e.to.y, width: 1 + (3 * e.total) / biggest, color: sentTo.has(e.to.id) ? '#7cfc00' : e.to.isMint ? '#ffd700' : '#ff8c1a' }));
        const labels = requests.map((r) => ({ x: r.to.x, y: r.to.y, text: '+' + Math.round(r.total / 1000) + 'k', color: sentTo.has(r.to.id) ? '#7cfc00' : r.to.isMint ? '#ffd700' : '#3fe08f' }));
        if (gameMap.show(lines, labels)) $('pm_gmhint').textContent = 'Drawn on the game map: orange arrows are planned sends, gold ones go into a mint, green ones are sent. The number is what each village receives.';
    }

    // ------------------------------------------------------------------ state
    let allVillages = [], groups = [];
    let world = { speed: 1, baseProd: 30, mpf: 6 }, mines = new Map();
    let plan = null, requests = [], queue = [], sentCount = 0;
    let busy = false, ready = false, haltShown = false;
    let nodes = [], nodeById = new Map(), zoom = 1, panX = 0, panY = 0, hoverId = null, pinnedId = null;

    // Every button that can send a request is switched here and nowhere else.
    function lock() {
        const off = !!limiter.halted;
        $('pm_add').disabled = off || !ready;
        $('pm_calc').disabled = off || !ready || busy;
        $('pm_go').disabled = off || busy || !plan || !queue.length || !canSend();
        $('pm_drawmap').disabled = !plan || !gameMap.here();                       // drawing sends nothing to the game
        $('pm_clearmap').disabled = !gameMap.hooked;
    }
    // Shown once any request has failed, in this script or another delivery script on the page. It never clears.
    onHalt = () => {
        const box = $('pm_halt');
        box.textContent = 'Stopped. ' + limiter.halted + ' ' + AFTER_STOP;
        box.style.display = '';
        lock();
        if (!haltShown && window.UI && UI.ErrorMessage) UI.ErrorMessage('Mint sends stopped: ' + limiter.halted, 8000);
        haltShown = true;
    };

    // ------------------------------------------------------------------ step 1: mint / group rows
    const readStore = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
    const saved = readStore(STORE_KEY), plannerSaved = readStore(PLANNER_KEY);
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
            '<td><select class="pm-mint">' + opt('', '- choose the mint village -', !mintId) + allVillages.map((v) => opt(v.id, v.name + ' (' + v.x + '|' + v.y + ')', String(v.id) === String(mintId))).join('') + '</select></td>' +
            '<td><select class="pm-group">' + opt('', '- choose the group -', !groupId) + groups.filter((g) => g.id !== '0').map((g) => opt(g.id, g.name, String(g.id) === String(groupId))).join('') + '</select></td>' +
            '<td><a href="#" class="pm-del" title="Remove this mint">&times;</a></td>';
        tr.querySelector('.pm-del').addEventListener('click', (e) => { e.preventDefault(); tr.remove(); });
        tr.querySelector('.pm-mint').addEventListener('change', (e) => {
            const g = tr.querySelector('.pm-group');
            const v = allVillages.find((x) => String(x.id) === e.target.value);
            if (v && !g.value) g.value = guessGroup(v.name) || '';
        });
        $('pm_rows').appendChild(tr);
    }
    const modeNow = () => (root.querySelector('input[name="pm_mode"]:checked') || {}).value === 'mint' ? 'mint' : 'stage';
    const setMode = (mode) => {
        root.querySelector('input[name="pm_mode"][value="' + (mode === 'mint' ? 'mint' : 'stage') + '"]').checked = true;
        root.dataset.mode = mode === 'mint' ? 'mint' : 'stage';
    };
    const readRows = () => [...$('pm_rows').querySelectorAll('tr')].map((tr) => ({ mint: tr.querySelector('.pm-mint').value, group: tr.querySelector('.pm-group').value }));

    // ------------------------------------------------------------------ step 2: plan a wave
    async function calculate() {
        if (limiter.halted) return onHalt();
        if (busy) return;
        const rows = readRows();
        const num = (id) => parseFloat($(id).value);
        const target = num('pm_target'), keep = num('pm_keep'), minSave = num('pm_minsave'), hours = num('pm_hours'), prodBonus = num('pm_prodbonus'), mpf = num('pm_mpf');
        if (!rows.length || rows.some((r) => !r.mint || !r.group)) return msg('Choose a mint village and a group in every row.', true);
        if (new Set(rows.map((r) => r.mint)).size < rows.length) return msg('Each mint village can only be listed once.', true);
        if (!(target > 0 && target <= 100) || !(keep >= 0 && keep < 100)) return msg('The fill level must be from 1 to 100%, and what senders keep from 0 to under 100%.', true);
        if (!(minSave > 0) || !(hours >= 0) || !(prodBonus >= 0) || !(mpf > 0)) return msg('Fields nearer and minutes per field must be above zero; hours and the production bonus zero or more.', true);
        const mintReceives = $('pm_mintrecv').checked;
        const mode = modeNow(), fbEndText = $('pm_fbend').value, every = num('pm_every'), packs = num('pm_packs'), relayFill = num('pm_relayfill');
        const minutesLeft = fbEndText ? (new Date(fbEndText).getTime() - serverNow().getTime()) / 60000 : NaN;
        if (mode === 'mint') {
            if (!(minutesLeft > 0)) return msg('Enter when the flag booster ends (server time); it has to be in the future.', true);
            if (!(every >= 5) || !(packs >= 0) || !(relayFill > 0 && relayFill <= 100)) return msg('Run every 5 minutes or more, packs 0% or more, relay fill from 1 to 100%.', true);
        }
        busy = true; lock();
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({ rows, target, keep, minSave, hours, prodBonus, mintReceives, mode, fbEnd: fbEndText, every, packs, relayFill }));
            // Everything is read fresh for each wave: what the villages hold and their merchants change all the time.
            const members = new Map(), byId = new Map();
            for (const g of new Set(rows.map((r) => r.group))) {
                const name = (groups.find((x) => x.id === g) || { name: g }).name;
                msg('Reading group ' + name + '…');
                const got = await fetchOverview(g, 'the group ' + name);
                members.set(g, new Set(got.villages.map((v) => v.id)));
                got.villages.forEach((v) => byId.set(v.id, v));
            }
            // A mint village outside its own group: read all villages once, so it too is up to date.
            if (mode === 'stage' && mintReceives && rows.some((r) => !byId.has(+r.mint))) {
                msg('Reading the mint villages…');
                (await fetchOverview(0, 'your village list')).villages.forEach((v) => { if (rows.some((r) => +r.mint === v.id)) byId.set(v.id, v); });
            }
            msg('Reading the transports on their way…');
            const incoming = await fetchIncoming();
            await restoreGroup();
            const own = readSent(), ownBy = new Map();
            for (const s of own) { if (!ownBy.has(s.to)) ownBy.set(s.to, [0, 0, 0]); s.res.forEach((a, i) => { ownBy.get(s.to)[i] += a; }); }
            const known = new Map(allVillages.map((v) => [v.id, v]));
            const mints = rows.map((r) => byId.get(+r.mint) || known.get(+r.mint));
            if (mints.some((m) => !m)) throw new Error('A mint village could not be found in your villages.');
            const mintIdx = new Map(mints.map((m, k) => [m.id, k]));
            const villages = [];
            const entry = (v, k, isMint) => {
                const levels = mines.get(v.id) || [30, 30, 30];
                const prodBy = levels.map((lv, i) => mineRate(lv, world) * (1 + prodBonus / 100 + (v.prodBonus ? v.prodBonus[i] : 0)));
                const page = incoming.byCoord.get(coordOf(v)) || [0, 0, 0], mine = ownBy.get(coordOf(v)) || [0, 0, 0];
                return { id: v.id, name: v.name, x: v.x, y: v.y, mint: k, isMint, cap: v.capacity, stock: v.stock, home: v.home, merchants: v.merchants, prodBy, incoming: [0, 1, 2].map((i) => Math.max(page[i], mine[i])) };
            };
            for (const v of byId.values()) {
                if (mintIdx.has(v.id)) continue;
                let best = -1, bestD = Infinity;
                rows.forEach((r, k) => {
                    if (!members.get(r.group).has(v.id)) return;
                    const d = Math.hypot(v.x - mints[k].x, v.y - mints[k].y);
                    if (d < bestD) { bestD = d; best = k; }
                });
                if (best >= 0) villages.push(entry(v, best, false));
            }
            if (!villages.length) throw new Error('The chosen groups contain no villages apart from the mints.');
            // The mints receive and never send. Before the mint like any other village (nearest of all), up to the same
            // fill level; during the mint without a limit (the autominter turns it into coins).
            mints.forEach((m, k) => { if (byId.has(m.id)) villages.push(entry(byId.get(m.id), k, true)); });
            const next = mode === 'mint'
                ? planMint(villages, mints, { minutesLeft, every, mpf, keep, packsPct: packs, relayFill, minSave })
                : planStaging(villages, mints, { target, keep, minSave, hours, mpf, mintReceives });
            next.mints = mints; next.target = target; next.mpf = mpf; next.mintReceives = mintReceives;
            next.mode = mode; next.every = every; next.minutesLeft = minutesLeft;
            next.incoming = { count: incoming.count, unread: incoming.unread, total: [...incoming.byCoord.values()].reduce((s, a) => s + a[0] + a[1] + a[2], 0), own: own.length };
            plan = next;                 // the old plan is only replaced once everything has been read
            buildRequests();
            renderPlan();
            if (gameMap.here()) drawGameMap();             // on the map screen: draw the plan there straight away
            const s = plan.stats;
            msg(s.moved ? millions(s.moved) + ' to send in ' + requests.length + ' requests.'
                : mode === 'mint' ? 'Nothing to send with the merchants at home now, or nothing that would arrive before the flag booster ends.'
                : 'Nothing to move with the merchants at home now: the far villages are empty, the near ones full, or the merchants are out.');
        } catch (e) {
            if (e.halt) msg('');
            else msg(e.cancel ? 'Stopped because the window was closed.' : e.message, true);
        }
        busy = false; renderSend();
        if (!$('pm_go').disabled) $('pm_go').focus();
    }
    // One request per receiving village, pulling from all of its senders; biggest first.
    function buildRequests() {
        const by = new Map();
        for (const s of plan.sends) {
            if (!by.has(s.to.id)) by.set(s.to.id, { to: s.to, sends: [], total: 0, res: [0, 0, 0], status: '' });
            const r = by.get(s.to.id);
            r.sends.push(s); r.total += s.total; r.res[0] += s.wood; r.res[1] += s.clay; r.res[2] += s.iron;
        }
        requests = [...by.values()].sort((a, b) => b.total - a.total);
        requests.forEach((r, n) => { r.n = n; });
        queue = requests.slice(); sentCount = 0;
        $('pm_log').textContent = '';
    }

    // ------------------------------------------------------------------ step 3: sending
    function renderSend() {
        $('pm_cstatus').textContent = plan ? sentCount + ' of ' + requests.length + ' requests sent' + (queue.length ? '' : plan.sends.length ? ' - this wave is done.' : '') : '';
        $('pm_bar').style.width = (requests.length ? Math.round((100 * sentCount) / requests.length) : 0) + '%';
        if (plan && queue.length && !limiter.halted) {
            const r = queue[0];
            $('pm_next').innerHTML = 'Next: <b>' + esc(r.to.name) + ' (' + r.to.x + '|' + r.to.y + ')</b> asks ' + r.sends.length + ' village' + (r.sends.length > 1 ? 's' : '') + ' for ' + fmt(r.res[0]) + ' wood, ' + fmt(r.res[1]) + ' clay, ' + fmt(r.res[2]) + ' iron';
        } else $('pm_next').textContent = plan && !queue.length && plan.sends.length && !limiter.halted
            ? (plan.mode === 'mint' ? 'Wave sent. Plan the next wave at ' + clock(plan.every) + ' (every ' + plan.every + ' minutes, as set).' : 'Wave sent. Plan the next wave when the merchants are back (see above).') : '';
        if (plan && !canSend()) $('pm_next').textContent = 'The game function for sending (TribalWars.post) is not on this page, so nothing can be sent from here. Run the script on a normal game page.';
        lock();
        for (const tr of $('pm_table').querySelectorAll('tbody tr')) {
            const r = requests[+tr.dataset.n];
            const next = queue.length && queue[0] === r && !limiter.halted;
            tr.className = r.status === 'sent' ? 'pm-done' : next ? 'pm-next' : '';
            tr.querySelector('.pm-st').textContent = r.status || (next ? 'next' : '');
        }
    }
    // One click = one request. Nothing here repeats by itself, and any failure ends in halt().
    async function sendNext() {
        if (limiter.halted) return onHalt();
        if (busy || !plan || !queue.length || !canSend()) return;
        busy = true; renderSend();
        const r = queue[0];
        try {
            const data = {};
            for (const s of r.sends) {
                data['resource[' + s.from.id + '][wood]'] = s.wood;
                data['resource[' + s.from.id + '][stone]'] = s.clay;
                data['resource[' + s.from.id + '][iron]'] = s.iron;
            }
            const answer = await requestResources(r.to.id, data, 'requesting resources for ' + r.to.name);
            queue.shift(); r.status = 'sent'; sentCount++;
            const now = Date.now(), own = readSent();
            for (const s of r.sends) own.push({ to: coordOf(r.to), res: [s.wood, s.clay, s.iron], arrive: now + s.arriveMin * 60000 + 60000 });
            writeSent(own);
            log(r.to.name + ': ' + fmt(r.total) + ' from ' + r.sends.length + ' village' + (r.sends.length > 1 ? 's' : '') + (answer && typeof answer.success === 'string' ? ' - ' + answer.success : ''));
            if (gameMap.hooked) drawGameMap();             // its arrows turn green
            if (!queue.length && window.UI && UI.SuccessMessage) UI.SuccessMessage('Wave sent: ' + sentCount + ' requests', 5000);
        } catch (e) {
            if (!e.halt) { if (e.cancel) log('Stopped because the window was closed.', true); else halt('Unexpected error while sending for ' + r.to.name + ' (' + e.message + ').'); }
        }
        busy = false; renderSend();
        if (!$('pm_go').disabled) $('pm_go').focus();
    }

    // ------------------------------------------------------------------ tables, stats, map
    function renderPlan() {
        $('pm_result').style.display = '';
        const s = plan.stats, V = plan.villages;
        const back = plan.sends.map((e) => e.backMin).sort((a, b) => a - b);
        const backCard = [back.length ? clock(back[back.length >> 1]) + ' / ' + clock(back[back.length - 1]) : '-', 'Half / all merchants back'];
        let cards;
        if (plan.mode === 'mint') {
            const left = Math.max(0, Math.round(plan.minutesLeft));
            cards = [
                [millions(s.moved), 'Sent in this wave'], [millions(s.direct), 'Straight to the mints'], [millions(s.relayed), 'Through a nearer village'],
                [s.senders, 'Villages sending'], [requests.length, 'Requests'], [fmt(s.merchants), 'Merchants used'],
                [Math.floor(left / 60) + 'h ' + (left % 60) + 'm', 'Until the flag booster ends'], [clock(plan.every), 'Run again at'], backCard,
                [millions(s.available), 'To get to the mints before the end (stock, mines, packs)'],
                [millions(s.alone), 'Of that, villages can manage on their own merchants'],
            ];
            if (s.tooLate > 0) cards.push([millions(s.tooLate), 'Too far to reach a mint in time']);
        } else {
            const far = s.beyond(FAR_FIELDS);
            cards = [
                [millions(s.moved), 'Moved in this wave'], [s.senders, 'Villages sending'], [requests.length, 'Villages receiving (requests)'], [fmt(s.merchants), 'Merchants used'],
                [s.meanBefore.toFixed(1) + ' &rarr; ' + s.meanAfter.toFixed(1), 'Average fields to the mint'], [millions(far[0]) + ' &rarr; ' + millions(far[1]), 'Held over ' + FAR_FIELDS + ' fields out'],
                backCard,
            ];
        }
        $('pm_gmhint').textContent = gameMap.here() ? '' : 'To see this plan drawn on the game map, run the script on the map screen.';
        $('pm_stats').innerHTML = cards.map(([v, l]) => '<div class="pm-stat"><b>' + v + '</b>' + l + '</div>').join('');
        const inc = plan.incoming;
        $('pm_incoming').textContent = 'Already on their way to these villages: ' + fmt(inc.count) + ' transport' + (inc.count === 1 ? '' : 's') + ' (' + millions(inc.total) + ') from the transports overview' +
            (inc.unread ? ', ' + inc.unread + ' row' + (inc.unread === 1 ? '' : 's') + ' of it could not be read' : '') + (inc.own ? '; ' + inc.own + ' of this script\'s own sends still arriving are counted as well.' : '.') +
            (plan.mode === 'mint' ? ' Relay villages are filled no higher than ' + $('pm_relayfill').value + '% counting those.' : ' Receiving villages keep room for those and for ' + $('pm_hours').value + 'h of their mines.');
        const mintName = (k) => plan.mints[k].name.replace(/ Noble$/, '');
        const fillOf = (v, after) => { const a = [0, 1, 2].map((r) => v.stock[r] + v.incoming[r] + (after ? v.got[r] - v.sent[r] : 0)); return Math.round((100 * Math.max(...a)) / v.cap); };
        $('pm_table').innerHTML = '<thead><tr><th class="num">#</th><th>Status</th><th>Receiving village</th><th class="num">Fields to mint</th><th class="num">From</th><th class="num">Wood</th><th class="num">Clay</th><th class="num">Iron</th><th class="num">Total</th><th class="num">Fullest after</th><th class="num">Longest trip</th><th>Mint</th></tr></thead><tbody>' +
            requests.map((r) => '<tr data-n="' + r.n + '"><td class="num">' + (r.n + 1) + '</td><td class="pm-st"></td><td>' + esc(r.to.name) + ' (' + r.to.x + '|' + r.to.y + ')</td><td class="num">' + r.to.dm.toFixed(1) + '</td><td class="num">' + r.sends.length + '</td><td class="num">' + fmt(r.res[0]) + '</td><td class="num">' + fmt(r.res[1]) + '</td><td class="num">' + fmt(r.res[2]) + '</td><td class="num">' + fmt(r.total) + '</td><td class="num">' + fillOf(r.to, true) + '%</td><td class="num">' + Math.max(...r.sends.map((x) => x.hop)).toFixed(1) + '</td><td>' + esc(mintName(r.to.mint)) + '</td></tr>').join('') + '</tbody>';
        $('pm_sends').innerHTML = '<thead><tr><th>From</th><th>To</th><th class="num">Wood</th><th class="num">Clay</th><th class="num">Iron</th><th class="num">Merchants</th><th class="num">Fields</th><th class="num">Fields nearer</th><th class="num">Arrives</th><th class="num">Merchants back</th></tr></thead><tbody>' +
            plan.sends.slice().sort((a, b) => b.from.dm - a.from.dm).map((e) => '<tr><td>' + esc(e.from.name) + ' (' + e.from.x + '|' + e.from.y + ')</td><td>' + esc(e.to.name) + ' (' + e.to.x + '|' + e.to.y + ')</td><td class="num">' + fmt(e.wood) + '</td><td class="num">' + fmt(e.clay) + '</td><td class="num">' + fmt(e.iron) + '</td><td class="num">' + e.merchants + '</td><td class="num">' + e.hop.toFixed(1) + '</td><td class="num">' + e.saved.toFixed(1) + '</td><td class="num">+' + e.arriveMin + ' min</td><td class="num">+' + e.backMin + ' min</td></tr>').join('') + '</tbody>';
        // How full the villages are by distance from their mint: now, and once this wave has arrived
        const ringRow = (label, L) => {
            if (!L.length) return '';
            const cap = L.reduce((t, v) => t + 3 * v.cap, 0), now = L.reduce((t, v) => t + v.stock[0] + v.stock[1] + v.stock[2], 0), moved = L.reduce((t, v) => t + v.got[0] + v.got[1] + v.got[2] - v.sent[0] - v.sent[1] - v.sent[2], 0);
            return '<tr><td>' + label + '</td><td class="num">' + L.length + '</td><td class="num">' + Math.round((100 * now) / cap) + '%</td><td class="num">' + Math.round((100 * (now + moved)) / cap) + '%</td></tr>';
        };
        const ringRows = ringRow('Mint villages', V.filter((v) => v.isMint)) + RINGS.map((a, i) => {
            const b = RINGS[i + 1];
            return ringRow(a + (b == null ? '+' : ' - ' + b) + ' fields', V.filter((v) => !v.isMint && v.dm >= a && (b == null || v.dm < b)));
        }).join('');
        $('pm_rings').innerHTML = '<thead><tr><th>From the mint</th><th class="num">Villages</th><th class="num">Full now</th><th class="num">After this wave</th></tr></thead><tbody>' + ringRows + '</tbody>';
        // map (a mint is in the list only when it may receive; otherwise it is drawn from the mint list)
        nodes = []; nodeById = new Map();
        plan.mints.forEach((m, k) => { if (!V.some((v) => v.isMint && v.id === m.id)) nodes.push({ id: m.id, name: m.name, x: m.x, y: m.y, role: 'mint', out: [], inn: [] }); });
        for (const v of V) nodes.push({ id: v.id, name: v.name, x: v.x, y: v.y, role: v.isMint ? 'mint' : v.role || 'idle', v, out: [], inn: [] });
        nodes.forEach((n) => nodeById.set(n.id, n));
        for (const e of plan.sends) { nodeById.get(e.from.id).out.push(e); nodeById.get(e.to.id).inn.push(e); }
        const shape = (role) => role === 'mint' ? '<svg viewBox="0 0 20 20"><polygon points="10,1 12.5,7.2 19,7.6 14,11.8 15.6,18.3 10,14.8 4.4,18.3 6,11.8 1,7.6 7.5,7.2" fill="' + COLORS.mint + '" stroke="#3e2b0d"/></svg>'
            : role === 'receiver' ? '<svg viewBox="0 0 20 20"><polygon points="10,2 18,10 10,18 2,10" fill="' + COLORS.receiver + '"/></svg>'
            : role === 'idle' ? '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5.5" fill="none" stroke="' + COLORS.idle + '" stroke-width="2.5"/></svg>'
            : '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5.5" fill="' + COLORS[role] + '"/></svg>';
        $('pm_legend').innerHTML = ['mint', 'sender', 'receiver', 'both', 'idle'].map((r) => '<span>' + shape(r) + ROLE_LABEL[r] + '</span>').join('');
        zoom = 1; panX = 0; panY = 0; hoverId = null; pinnedId = null;
        drawMap(); updateDetail(); renderSend();
    }
    function updateDetail() {
        const n = nodeById.get(hoverId != null ? hoverId : pinnedId);
        if (!n) { $('pm_detail').textContent = 'Hover or click a village for details.'; return; }
        const lines = ['<b>' + esc(n.name) + '</b> (' + n.x + '|' + n.y + ') &middot; ' + ROLE_LABEL[n.role] + (n.v ? ' &middot; ' + n.v.dm.toFixed(1) + ' fields from its mint' : '')];
        if (n.v) {
            const v = n.v, pct = (a) => Math.round((100 * Math.max(...a)) / v.cap) + '%';
            const after = [0, 1, 2].map((r) => v.stock[r] - v.sent[r] + v.got[r]);
            lines.push('Holds ' + v.stock.map(fmt).join(' / ') + ' (' + pct(v.stock) + '), after this wave ' + after.map(fmt).join(' / ') + ' (' + pct(after) + '). Merchants at home ' + v.home + ' of ' + v.merchants + '.');
            if (v.incoming.some((a) => a > 0)) lines.push('Already on its way here: ' + v.incoming.map(fmt).join(' / ') + '.');
        }
        if (n.out.length) lines.push('Sends ' + n.out.map((e) => fmt(e.total) + ' to ' + esc(e.to.name) + ' (' + e.hop.toFixed(1) + ' fields, ' + e.saved.toFixed(1) + ' nearer)').join('; '));
        if (n.inn.length) lines.push('Receives ' + n.inn.map((e) => fmt(e.total) + ' from ' + esc(e.from.name)).join('; '));
        $('pm_detail').innerHTML = lines.join('<br>');
    }
    function drawMap() {
        const canvas = $('pm_map'), ctx = canvas.getContext && canvas.getContext('2d');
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
        const fEdges = focus ? new Set(focus.out.concat(focus.inn)) : null;
        const fNodes = focus ? new Set([focus.id].concat(focus.out.map((e) => e.to.id), focus.inn.map((e) => e.from.id))) : null;
        ctx.save(); ctx.beginPath(); ctx.rect(mg.l, mg.t, pw, ph); ctx.clip();
        const biggest = Math.max(1, ...plan.sends.map((e) => e.total));
        for (const e of plan.sends) {
            const a = P(e.from.x, e.from.y), b = P(e.to.x, e.to.y), on = fEdges && fEdges.has(e);
            ctx.globalAlpha = fEdges ? (on ? 1 : 0.06) : 0.45;
            ctx.strokeStyle = COLORS.sender; ctx.lineWidth = on ? 3 : 0.6 + (2 * e.total) / biggest;
            ctx.beginPath(); ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); ctx.stroke();
            const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx), px = a.cx + (b.cx - a.cx) * 0.6, py = a.cy + (b.cy - a.cy) * 0.6, sz = on ? 7 : 4;
            ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang)); ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5)); ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath(); ctx.fillStyle = COLORS.sender; ctx.fill();
            ctx.globalAlpha = 1;
        }
        const rank = { idle: 0, sender: 1, both: 2, receiver: 3, mint: 4 };
        for (const n of nodes.slice().sort((a, b) => rank[a.role] - rank[b.role])) {
            const { cx, cy } = P(n.x, n.y);
            ctx.globalAlpha = fNodes && !fNodes.has(n.id) ? 0.18 : 1;
            if (n.role === 'mint') {
                ctx.beginPath();
                for (let i = 0; i < 10; i++) { const r = i % 2 ? 5.5 : 12, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
                ctx.closePath(); ctx.fillStyle = COLORS.mint; ctx.fill(); ctx.strokeStyle = COLORS.text; ctx.lineWidth = 1.5; ctx.stroke();
            } else if (n.role === 'receiver') {
                ctx.beginPath(); ctx.moveTo(cx, cy - 6.5); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx, cy + 6.5); ctx.lineTo(cx - 6.5, cy); ctx.closePath();
                ctx.fillStyle = COLORS.receiver; ctx.fill(); ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 2; ctx.stroke();
            } else if (n.role === 'idle') {
                ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 2 * Math.PI); ctx.fillStyle = COLORS.bg; ctx.fill(); ctx.strokeStyle = COLORS.idle; ctx.lineWidth = 2; ctx.stroke();
            } else {
                ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 2 * Math.PI); ctx.fillStyle = COLORS[n.role]; ctx.fill(); ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 1; ctx.stroke();
            }
            if (n.id === hoverId || n.id === pinnedId) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 2 * Math.PI); ctx.strokeStyle = COLORS.hi; ctx.lineWidth = 2.5; ctx.stroke(); }
            ctx.globalAlpha = 1;
        }
        ctx.font = '11px sans-serif';
        for (const n of nodes) {
            if (!(n.role === 'mint' || (fNodes && fNodes.has(n.id)))) continue;
            const { cx, cy } = P(n.x, n.y), text = n.name.replace(/ Noble$/, '');
            ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.strokeText(text, cx + 10, cy + (n.role === 'mint' ? -9 : 4)); ctx.fillStyle = COLORS.text; ctx.fillText(text, cx + 10, cy + (n.role === 'mint' ? -9 : 4));
        }
        ctx.restore();
    }
    (function mapEvents() {
        const canvas = $('pm_map'), tip = $('pm_tip');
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
    $('pm_add').addEventListener('click', () => addRow('', ''));
    $('pm_calc').addEventListener('click', calculate);
    $('pm_go').addEventListener('click', sendNext);
    $('pm_drawmap').addEventListener('click', () => { drawGameMap(); lock(); });
    $('pm_clearmap').addEventListener('click', () => { gameMap.clear(); $('pm_gmhint').textContent = 'Cleared from the game map.'; });
    const setLayout = (side) => {
        root.classList.toggle('pm-sidebar', side);
        $('pm_layout').textContent = side ? 'Full window' : 'Side panel';
        if (plan) drawMap();
    };
    $('pm_layout').addEventListener('click', (e) => { e.preventDefault(); setLayout(!root.classList.contains('pm-sidebar')); });
    setLayout(gameMap.here());                            // on the map screen, start as a side panel so the map shows
    setMode('stage');
    root.querySelectorAll('input[name="pm_mode"]').forEach((r) => r.addEventListener('change', () => setMode(modeNow())));
    // Enter sends only while the "Send next request" button itself has the focus, so Enter anywhere else (the game
    // page, a dropdown, another button) never sends anything. Holding it repeats, one request at a time.
    root.addEventListener('keydown', (e) => {
        const go = $('pm_go');
        if (e.key !== 'Enter' || e.target !== go || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault();
        if (!go.disabled) go.click();
    });
    // Closing stops the work in hand: the request already on its way finishes, nothing further is sent.
    $('pm_close').addEventListener('click', (e) => { e.preventDefault(); cancelled = true; root.style.display = 'none'; });
    window.__mintSends = { show: () => { cancelled = false; root.style.display = 'flex'; if (limiter.halted) onHalt(); }, planStaging, planMint };

    // ------------------------------------------------------------------ start: read villages, groups and world speed
    (async function init() {
        if (limiter.halted) { msg(''); return onHalt(); }     // another delivery script on this page already stopped
        try {
            const w = await fetchWorld();
            if (w) { world = w; $('pm_mpf').value = w.mpf; }
            const all = await fetchOverview(0, 'your village list');
            mines = await fetchMines();
            await restoreGroup();
            allVillages = all.villages.sort((a, b) => a.name.localeCompare(b.name));
            groups = all.groups;
            const here = game_data.village || {}, hereLevel = here.buildings ? +here.buildings.wood : 0, hereRow = allVillages.find((v) => v.id === here.id);
            const seen = hereLevel > 0 && here.wood_prod > 0 ? Math.round(((here.wood_prod * 3600) / mineRate(hereLevel, world) - 1 - (hereRow ? hereRow.prodBonus[0] : 0)) * 100) : null;
            if (saved.prodBonus >= 0) $('pm_prodbonus').value = saved.prodBonus;
            else if (plannerSaved.prodBonus >= 0) $('pm_prodbonus').value = plannerSaved.prodBonus;
            else if (seen != null && seen >= 0 && seen <= 300) $('pm_prodbonus').value = seen;
            for (const [k, id] of [['target', 'pm_target'], ['keep', 'pm_keep'], ['minSave', 'pm_minsave'], ['hours', 'pm_hours']]) if (saved[k] != null && saved[k] >= 0) $(id).value = saved[k];
            if (saved.mintReceives === false) $('pm_mintrecv').checked = false;
            for (const [k, id] of [['every', 'pm_every'], ['packs', 'pm_packs'], ['relayFill', 'pm_relayfill']]) if (saved[k] != null && saved[k] >= 0) $(id).value = saved[k];
            if (saved.fbEnd) $('pm_fbend').value = saved.fbEnd;
            if (saved.mode === 'mint') setMode('mint');
            // Mint rows: this script's own, else the delivery planner's, else villages with "mint" in the name
            const ids = new Set(allVillages.map((v) => String(v.id))), gids = new Set(groups.map((g) => g.id));
            const ok = (list) => (list || []).filter((r) => ids.has(String(r.mint)) && gids.has(String(r.group)));
            const rows = ok(saved.rows).length ? ok(saved.rows) : ok(plannerSaved.rows);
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
                (w ? '' : ' Enter the merchant minutes per field.') + (canSend() ? '' : ' Sending is not possible on this page (TribalWars.post is missing).'), !w || !canSend());
        } catch (e) {
            if (e.halt) msg('');
            else msg(e.cancel ? 'Closed before your villages were read. Refresh the page and run the script again.' : e.message, true);
        }
    })();
})();
