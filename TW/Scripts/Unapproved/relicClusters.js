/*
 * Relic Clusters
 *
 * Finds the 2 areas of your villages where all of your offence relics, equipped together, reach the most
 * villages. Unlike a planner that spreads relics over the whole account, every relic of a cluster sits in one
 * connected patch, so the relics overlap where your villages are densest.
 *
 * How to use
 *   1. Run on any in-game page (desktop layout, premium for the production overview).
 *   2. Check the settings (10 relics, range 4 = Renowned, each village aiming to be in range of all 10) and, if
 *      you like, pick the village group that should count (e.g. your offence villages). Relics may sit in any
 *      of your villages.
 *   3. Click "Find clusters". The map shows every village, the 2 clusters and each relic's range.
 *   4. Copy the coordinate lists: where to equip the relics, and which villages are in range.
 *
 * How the clusters are scored
 *   - Relics differ in type and secondary stats, so every relic in range adds something (the 20% cap is per stat,
 *     and a set of different relics touches many stats). A village counts up to the "target" number of relics in
 *     range (default 10, i.e. all of them); more than that adds nothing. Range: straight-line distance, inclusive.
 *   - The score is the number of relics in range, summed over the villages (default). With the target at 10 each
 *     relic simply counts the villages it reaches, so the relics go where most villages are within range of them.
 *     The other aim, "most villages in range of the target number", puts villages that reach the target first;
 *     with a target of 10 that only finds a tight blob of about 10 villages, so it is meant for lower targets.
 *   - A cluster is up to N relics in different villages, each within "spread" fields of another relic of the
 *     same cluster (default twice the range, so the areas touch).
 *   - Cluster 2 is the best cluster among the villages cluster 1 does not reach: no village is in both.
 *
 * Reads one page (two if you choose a group). Sends nothing, changes nothing.
 */
(function () {
    'use strict';

    if (window.__relicClusters && window.__relicClusters.show) { window.__relicClusters.show(); return; }
    if (typeof game_data === 'undefined') {
        alert('Run this on a Tribal Wars game page while logged in.');
        return;
    }

    // ------------------------------------------------------------------ settings
    const DEFAULTS = { relics: 10, range: 4, target: 10, clusters: 2, aim: 'total' };
    const MIN_GAP_MS = 200;          // the game rejects requests that are closer together than this
    const REQUEST_GAP_MS = 250;
    const GAP_MS = Math.max(MIN_GAP_MS, REQUEST_GAP_MS);
    const STORE_KEY = 'relc2_' + (game_data.world || 'world');

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ------------------------------------------------------------------ requests
    // Uses the same page-wide queue as the delivery scripts, so requests from any of them are never closer than
    // GAP_MS. If one of them has stopped after a failed request, this script sends nothing either.
    const limiter = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    const AFTER_STOP = 'No more requests will be sent. Refresh the page and run the script again.';
    const looksLikeBotCheck = (html) => /bot[_-]?protect|bot_check|botprotection|captcha/i.test(html);
    let onHalt = () => {};
    function halt(reason) {
        if (!limiter.halted) limiter.halted = reason || 'A request failed.';
        onHalt();
        const e = new Error(limiter.halted);
        e.halt = true;
        return e;
    }
    function gameRequest(url, doing) {
        const run = async () => {
            if (limiter.halted) throw halt();
            for (let wait; (wait = limiter.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (limiter.halted) throw halt();
            let res, text;
            try {
                res = await fetch(url, { credentials: 'include' });
                text = await res.text();
            } catch (e) {
                throw halt('Network error while ' + doing + ' (' + (e && e.message ? e.message : e) + ').');
            } finally {
                limiter.last = Date.now();
            }
            if (!res.ok) throw halt('The game answered HTTP ' + res.status + ' while ' + doing + '.');
            if (looksLikeBotCheck(text)) throw halt('Bot protection appeared while ' + doing + '.');
            return text;
        };
        const result = limiter.tail.then(run);
        limiter.tail = result.catch(() => {});
        return result;
    }
    const toDoc = (html) => new DOMParser().parseFromString(html, 'text/html');
    const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;

    // ------------------------------------------------------------------ reading the village list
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
    // Rows of the production overview (desktop layout), as the delivery planner reads them.
    function parseProduction(doc) {
        const villages = [];
        for (const row of doc.querySelectorAll('#production_table .row_a, #production_table .row_b')) {
            const label = row.querySelector('.quickedit-vn');
            const nameEl = row.querySelector('.quickedit-label');
            if (!label || !nameEl) continue;
            const text = nameEl.textContent.trim();
            const m = [...text.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            if (!m) continue;
            villages.push({
                id: toInt(label.getAttribute('data-id')),
                name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K\d+\s*$/, ''),
                x: +m[1], y: +m[2],
            });
        }
        const head = doc.querySelector('#production_table th:nth-child(2)');
        const cm = head && head.textContent.match(/\((\d+)\)/);
        return { villages, expected: cm ? +cm[1] : null };
    }
    function productionDoc(text, doing, mayBeEmpty) {
        const doc = toDoc(text);
        if (doc.querySelector('#production_table')) return doc;
        if (mayBeEmpty && doc.querySelector('.group-menu-item')) return doc;
        throw halt('The production overview did not come back while ' + doing + ' (logged out, no premium, or not the desktop layout).');
    }
    const myGroup = game_data.group_id == null ? null : String(game_data.group_id);
    let groupsLeft = [];
    async function fetchOverview(groupId, label) {
        const doing = 'reading ' + label;
        const base = game_data.link_base_pure + 'overview_villages&mode=prod&group=' + groupId;
        groupsLeft.push(String(groupId));
        const doc = productionDoc(await gameRequest(base + '&page=-1', doing), doing, String(groupId) !== '0');
        const got = parseProduction(doc);
        const byId = new Map(got.villages.map((v) => [v.id, v]));
        if (got.expected != null && byId.size < got.expected) {
            const pages = Math.max(doc.querySelectorAll('.paged-nav-item').length, 1);
            for (let p = 0; p < pages + 1 && byId.size < got.expected; p++) {
                const d = doing + ' (page ' + (p + 1) + ')';
                for (const v of parseProduction(productionDoc(await gameRequest(base + '&page=' + p, d), d)).villages) byId.set(v.id, v);
            }
            if (byId.size < got.expected) throw halt('Only ' + byId.size + ' of ' + got.expected + ' villages came back while ' + doing + '.');
        }
        return { villages: [...byId.values()], groups: parseGroups(doc) };
    }
    // Reading a page with a group filter changes the group selected in the game; this puts yours back.
    async function restoreGroup() {
        if (myGroup == null || groupsLeft.every((g) => g === myGroup)) { groupsLeft = []; return; }
        const doing = 'switching back to your selected group';
        productionDoc(await gameRequest(game_data.link_base_pure + 'overview_villages&mode=prod&group=' + myGroup, doing), doing, true);
        groupsLeft = [];
    }

    // >>> CLUSTER CORE (pure: no page access, so it can be tested on its own)
    /*
     * villages: [{ id, name, x, y, counts (default true), canHold (default true) }]
     *   counts  - the village is part of the score
     *   canHold - a relic may be equipped here
     * opt: { relics, range, target, spread, clusters, aim }
     *   target      - a village counts up to this many relics in range (default 10, capped at relics)
     *   aim 'total' - most relics in range, summed over villages (each village up to the target). Default.
     *   aim 'full'  - most villages in range of the target number first, then the sum as above
     * Returns { clusters: [{ relics: [index], hits: Map(index -> relics in range), value (relics in range, summed),
     *           full (villages at the target), partial, wasted (relics in range beyond the target) }], cover }
     * hits leaves out villages an earlier cluster reaches.
     */
    function planRelicClusters(villages, opt) {
        const o = Object.assign({}, DEFAULTS, opt || {});
        if (!(o.spread > 0)) o.spread = 2 * o.range;
        o.target = Math.max(1, Math.min(o.relics, o.target || o.relics));
        const n = villages.length, r2 = o.range * o.range, s2 = o.spread * o.spread;
        const d2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
        const countOf = (k) => Math.min(o.target, k);
        // what one village is worth to the search: in 'full' a village at the target outweighs any number of partial ones
        const FULL = o.aim === 'full' ? 1000 * o.target : 0;
        const val = (k) => countOf(k) + (k >= o.target ? FULL : 0);

        // cover[i]: villages a relic in village i reaches (itself included). near[i]: relic spots linked to i.
        const byCoord = new Map(villages.map((v, i) => [v.x + '|' + v.y, i]));
        const cover = villages.map((v) => {
            const out = [];
            for (let dy = -o.range; dy <= o.range; dy++) {
                const hw = Math.floor(Math.sqrt(Math.max(0, r2 - dy * dy)));
                for (let dx = -hw; dx <= hw; dx++) { const j = byCoord.get((v.x + dx) + '|' + (v.y + dy)); if (j != null) out.push(j); }
            }
            return out;
        });
        const near = villages.map(() => []);
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (d2(villages[i], villages[j]) <= s2) { near[i].push(j); near[j].push(i); }

        const counts = villages.map((v) => v.counts !== false);
        const taken = new Uint8Array(n);     // reached by an earlier cluster
        const holdable = villages.map((v) => v.canHold !== false);
        const hits = new Int16Array(n);

        // Score of a set of relic spots: value, then villages reached, then how compact it is.
        function evaluate(set) {
            hits.fill(0);
            for (const i of set) for (const j of cover[i]) hits[j]++;
            let value = 0, reached = 0;
            for (let j = 0; j < n; j++) if (hits[j] && counts[j]) { value += val(hits[j]); reached++; }
            let cx = 0, cy = 0;
            for (const i of set) { cx += villages[i].x; cy += villages[i].y; }
            cx /= set.length || 1; cy /= set.length || 1;
            let spreadSum = 0;
            for (const i of set) spreadSum += Math.hypot(villages[i].x - cx, villages[i].y - cy);
            return { value, reached, spreadSum };
        }
        const better = (a, b) => !b || a.value > b.value + 1e-9 || (Math.abs(a.value - b.value) <= 1e-9 && (a.reached > b.reached || (a.reached === b.reached && a.spreadSum < b.spreadSum - 1e-9)));
        function connected(set) {
            if (set.length <= 1) return true;
            const inSet = new Set(set), seen = new Set([set[0]]), st = [set[0]];
            while (st.length) { const i = st.pop(); for (const j of near[i]) if (inSet.has(j) && !seen.has(j)) { seen.add(j); st.push(j); } }
            return seen.size === set.length;
        }

        // Greedy from one seed: add the linked spot that adds the most value until nothing more is gained.
        function grow(seed, spots) {
            const set = [seed], used = new Set(set), h = new Int16Array(n);
            for (const j of cover[seed]) h[j]++;
            const frontier = new Set(near[seed].filter((j) => spots.has(j)));
            const sx = villages[seed].x, sy = villages[seed].y;
            while (set.length < o.relics) {
                let best = -1, bg = 0, bn = 0, bd = Infinity;
                for (const f of frontier) {
                    if (used.has(f)) continue;
                    let g = 0, nw = 0;
                    for (const j of cover[f]) if (counts[j]) { g += val(h[j] + 1) - val(h[j]); if (!h[j]) nw++; }
                    const dd = (villages[f].x - sx) ** 2 + (villages[f].y - sy) ** 2;
                    if (g > bg + 1e-9 || (g > 1e-9 && Math.abs(g - bg) <= 1e-9 && (nw > bn || (nw === bn && dd < bd)))) { best = f; bg = g; bn = nw; bd = dd; }
                }
                if (best < 0) break;
                set.push(best); used.add(best);
                for (const j of cover[best]) h[j]++;
                for (const j of near[best]) if (spots.has(j) && !used.has(j)) frontier.add(j);
            }
            return set;
        }

        // Swap one relic at a time for any other linked spot while the score improves.
        function improve(set, spots) {
            let cur = evaluate(set);
            for (let pass = 0; pass < 6; pass++) {
                let changed = false;
                for (let k = 0; k < set.length; k++) {
                    const rest = set.filter((_, q) => q !== k), inSet = new Set(set);
                    const options = new Set();
                    for (const i of rest) for (const j of near[i]) if (spots.has(j) && !inSet.has(j)) options.add(j);
                    if (!rest.length) continue;
                    let bestSet = null, bestScore = cur;
                    for (const q of options) {
                        const trial = rest.concat([q]);
                        if (!connected(trial)) continue;
                        const sc = evaluate(trial);
                        if (better(sc, bestScore)) { bestScore = sc; bestSet = trial; }
                    }
                    if (bestSet) { set = bestSet; cur = bestScore; changed = true; }
                }
                // a spare relic (fewer placed than allowed) is added wherever it still helps
                if (set.length < o.relics) {
                    const inSet = new Set(set), options = new Set();
                    for (const i of set) for (const j of near[i]) if (spots.has(j) && !inSet.has(j)) options.add(j);
                    let add = null, sc0 = cur;
                    for (const q of options) { const sc = evaluate(set.concat([q])); if (sc.value > sc0.value + 1e-9) { sc0 = sc; add = q; } }
                    if (add != null) { set = set.concat([add]); cur = sc0; changed = true; }
                }
                if (!changed) break;
            }
            return { set, score: cur };
        }

        function bestCluster() {
            const spots = new Set();
            for (let i = 0; i < n; i++) if (holdable[i] && cover[i].some((j) => counts[j])) spots.add(i);
            if (!spots.size) return null;
            // Greedy from every possible spot, then polish the best few distinct results.
            const tried = new Map();
            for (const s of spots) {
                const set = grow(s, spots), key = set.slice().sort((a, b) => a - b).join(',');
                if (!tried.has(key)) tried.set(key, { set, score: evaluate(set) });
            }
            // Also: the N relic spots nearest to each village (a tight blob, where many villages see every relic).
            for (const a of spots) {
                const set = [...spots].sort((p, q) => d2(villages[p], villages[a]) - d2(villages[q], villages[a])).slice(0, o.relics);
                if (!connected(set)) continue;
                const key = set.slice().sort((p, q) => p - q).join(',');
                if (!tried.has(key)) tried.set(key, { set, score: evaluate(set) });
            }
            const top = [...tried.values()].sort((a, b) => (better(a.score, b.score) ? -1 : better(b.score, a.score) ? 1 : 0)).slice(0, 12);
            let best = null;
            for (const t of top) { const r = improve(t.set.slice(), spots); if (!best || better(r.score, best.score)) best = r; }
            return best && best.score.value > 0 ? best : null;
        }

        const clusters = [];
        for (let c = 0; c < o.clusters; c++) {
            const b = bestCluster();
            if (!b) break;
            const h = new Map();
            for (const i of b.set) for (const j of cover[i]) if (!taken[j]) h.set(j, (h.get(j) || 0) + 1);
            let full = 0, partial = 0, wasted = 0, value = 0;
            for (const [j, k] of h) {
                if (!counts[j]) continue;
                value += countOf(k);
                if (k >= o.target) full++; else partial++;
                if (k > o.target) wasted += k - o.target;
            }
            clusters.push({ relics: b.set, hits: h, value, full, partial, wasted });
            // the next cluster may not count, or hold a relic in, any village this one reaches
            for (const j of h.keys()) { counts[j] = false; holdable[j] = false; taken[j] = 1; }
        }
        return { clusters, cover, options: o };
    }
    // <<< CLUSTER CORE

    // ------------------------------------------------------------------ interface (same look as the delivery planner)
    const CSS = `
#relc { position: fixed; top: 20px; left: 20px; right: 20px; bottom: 20px; z-index: 99990; background: #f4e4bc; border: 2px solid #7d510f; border-radius: 6px; box-shadow: 0 6px 30px rgba(0,0,0,.55); font: 13px Verdana, Arial, sans-serif; color: #3e2b0d; display: flex; flex-direction: column; }
#relc .relc-head { background: #c1a264; padding: 8px 12px; font-weight: bold; font-size: 14px; display: flex; justify-content: space-between; align-items: center; border-radius: 4px 4px 0 0; }
#relc .relc-head a { color: #3e2b0d; text-decoration: none; font-size: 18px; padding: 0 6px; }
#relc .relc-body { padding: 12px; overflow: auto; flex: 1; }
#relc h3 { margin: 16px 0 6px; font-size: 14px; color: #603000; }
#relc h3:first-child { margin-top: 0; }
#relc table.relc-t { border-collapse: collapse; background: #fff8e6; }
#relc table.relc-t th { background: #c1a264; padding: 4px 8px; text-align: left; position: sticky; top: 0; white-space: nowrap; }
#relc table.relc-t td { padding: 3px 8px; border-bottom: 1px solid #e3d3a6; white-space: nowrap; }
#relc td.num, #relc th.num { text-align: right; }
#relc select, #relc input[type=number] { padding: 3px; font-size: 13px; }
#relc select { max-width: 320px; }
#relc .relc-opts { display: flex; flex-wrap: wrap; gap: 8px 22px; margin: 10px 0; align-items: center; }
#relc .relc-opts input[type=number] { width: 60px; }
#relc .relc-msg { margin-left: 10px; }
#relc .relc-bad { color: #b00000; }
#relc .relc-stats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
#relc .relc-stat { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 6px 12px; text-align: center; min-width: 110px; }
#relc .relc-stat b { display: block; font-size: 17px; color: #603000; }
#relc .relc-flex { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
#relc .relc-mapwrap { position: relative; }
#relc canvas { background: #fff8ee; border: 1px solid #c1a264; border-radius: 4px; display: block; cursor: crosshair; max-width: 100%; }
#relc .relc-tip { position: absolute; display: none; pointer-events: none; background: #f4e4bc; border: 1px solid #7d510f; border-radius: 3px; padding: 3px 7px; font-size: 12px; white-space: nowrap; z-index: 2; }
#relc .relc-side { flex: 1; min-width: 330px; max-width: 560px; }
#relc .relc-legend span { display: inline-flex; align-items: center; gap: 4px; margin: 0 12px 4px 0; }
#relc .relc-legend svg { width: 16px; height: 16px; }
#relc .relc-detail { background: #fff8e6; border: 1px solid #c1a264; border-radius: 4px; padding: 8px; min-height: 54px; line-height: 1.5; margin: 6px 0 4px; }
#relc .relc-wrap { max-height: 300px; overflow: auto; border: 1px solid #c1a264; display: inline-block; max-width: 100%; }
#relc .relc-hint { font-size: 11px; color: #6b5a3a; margin-top: 4px; }
#relc .relc-list { margin-bottom: 8px; }
#relc .relc-list-h { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
#relc .relc-list textarea { width: 100%; box-sizing: border-box; font: 12px Consolas, monospace; background: #fff8e6; color: #3e2b0d; border: 1px solid #c1a264; border-radius: 4px; padding: 6px; resize: vertical; }
#relc .relc-halt { background: #b00000; color: #fff; font-weight: bold; padding: 10px 12px; border-radius: 4px; margin-bottom: 12px; line-height: 1.5; position: sticky; top: 0; z-index: 3; }
#relc .relc-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
#relc input[type=button]:disabled { opacity: .45; cursor: default; }
`;
    // Cluster colours: blue and orange, as the delivery map's "direct" and "feeder" colours.
    const COLORS = { c: ['#2a78d6', '#eb6834'], other: '#b9a888', mine: '#f0c800', bg: '#fff8ee', grid: '#e6dcc3', text: '#3e2b0d', axis: '#8d6e63', hi: '#804000' };
    const CL_NAME = ['Cluster 1', 'Cluster 2'];

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.id = 'relc';
    root.innerHTML =
        '<div class="relc-head"><span>Relic clusters</span><a href="#" id="relc_close" title="Close">&times;</a></div>' +
        '<div class="relc-body">' +
        '<div class="relc-halt" id="relc_halt" style="display:none"></div>' +
        '<h3>1. Settings</h3>' +
        '<div class="relc-opts">' +
        '<label>Relics per cluster <input type="number" id="relc_relics" min="1" max="10" value="' + DEFAULTS.relics + '"></label>' +
        '<label title="Renowned = 4, Superior / Enhanced = 3, Sturdy / Shoddy = 2">Range (fields) <input type="number" id="relc_range" min="1" max="10" value="' + DEFAULTS.range + '"></label>' +
        '<label title="A village counts up to this many relics in range; more adds nothing. 10 = every village should see all 10 relics.">Target relics per village <input type="number" id="relc_target" min="1" max="10" value="' + DEFAULTS.target + '"></label>' +
        '<label title="Each relic must be within this many fields of another relic of the same cluster. Twice the range means their areas touch.">Spread (fields) <input type="number" id="relc_spread" min="1" max="40" step="0.5" value="8"></label>' +
        '<label>Aim for <select id="relc_aim"><option value="total">most relics in range, summed over villages</option><option value="full">most villages in range of the target number</option></select></label>' +
        '<label title="Only these villages count towards the score. Relics may still be equipped in any of your villages.">Villages that count <select id="relc_group"><option value="0">All villages</option></select></label>' +
        '</div>' +
        '<input type="button" class="btn" id="relc_calc" value="Find clusters" disabled><span class="relc-msg" id="relc_msg">Reading your villages&hellip;</span>' +
        '<div id="relc_result" style="display:none">' +
        '<h3>2. Clusters</h3><div class="relc-stats" id="relc_stats"></div>' +
        '<div class="relc-flex"><div class="relc-mapwrap"><canvas id="relc_map" width="680" height="700"></canvas><div class="relc-tip" id="relc_tip"></div>' +
        '<div class="relc-hint">Hover a village for its relics in range. Click to pin. Scroll to zoom, drag to pan, double-click to reset.</div></div>' +
        '<div class="relc-side"><div class="relc-legend" id="relc_legend"></div>' +
        '<div><label><input type="checkbox" id="relc_rings" checked> Show relic ranges</label></div>' +
        '<div class="relc-detail" id="relc_detail">Hover or click a village for details.</div>' +
        '<div id="relc_lists"></div></div></div>' +
        '<h3>Relic villages</h3><div class="relc-wrap"><table class="relc-t" id="relc_table"></table></div>' +
        '</div></div>';
    document.body.appendChild(root);
    const $ = (id) => root.querySelector('#' + id);
    const msg = (text, bad) => { $('relc_msg').textContent = text; $('relc_msg').className = 'relc-msg' + (bad ? ' relc-bad' : ''); };

    // ------------------------------------------------------------------ state
    let allVillages = [], groups = [], ready = false, busy = false, result = null;
    const groupCache = new Map();
    let zoom = 1, panX = 0, panY = 0, hoverIdx = null, pinnedIdx = null;
    let info = [];      // per village: { cluster, hits, relic }

    function lock() { $('relc_calc').disabled = !!limiter.halted || !ready || busy; }
    onHalt = () => {
        const box = $('relc_halt');
        box.textContent = 'Stopped. ' + limiter.halted + ' ' + AFTER_STOP;
        box.style.display = '';
        lock();
    };

    const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; } })();
    const readNum = (id, min, max) => { const v = parseFloat($(id).value); return isFinite(v) && v >= min && v <= max ? v : null; };

    async function calculate() {
        if (limiter.halted) return onHalt();
        if (busy) return;
        const relics = readNum('relc_relics', 1, 10), range = readNum('relc_range', 1, 10), target = readNum('relc_target', 1, 10), spread = readNum('relc_spread', 1, 40);
        if ([relics, range, target, spread].some((v) => v == null)) return msg('Check the settings: relics 1-10, range 1-10, target 1-10, spread 1-40.', true);
        const groupId = $('relc_group').value, aim = $('relc_aim').value;
        busy = true; lock();
        try {
            let counted = null;
            if (groupId !== '0') {
                if (!groupCache.has(groupId)) {
                    msg('Reading the group…');
                    const g = await fetchOverview(groupId, 'the chosen group');
                    await restoreGroup();
                    groupCache.set(groupId, new Set(g.villages.map((v) => v.id)));
                }
                counted = groupCache.get(groupId);
                if (!counted.size) { msg('That group has no villages.', true); return; }
            }
            localStorage.setItem(STORE_KEY, JSON.stringify({ relics, range, target, spread, group: groupId, aim }));
            msg('Searching…');
            await sleep(30);   // let the message show before the search blocks the page
            const t0 = performance.now();
            const vs = allVillages.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, counts: !counted || counted.has(v.id) }));
            result = planRelicClusters(vs, { relics, range, target, spread, clusters: 2, aim });
            if (!result.clusters.length) { msg('No cluster found.', true); return; }
            msg('Done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s.' + (result.clusters.length < 2 ? ' Only one cluster: no villages left outside it.' : ''));
            renderResult(counted);
        } catch (e) {
            if (!e.halt) msg(e.message, true); else msg('');
        } finally { busy = false; lock(); }
    }

    function renderResult(counted) {
        $('relc_result').style.display = '';
        const o = result.options;
        const counting = counted ? counted.size : allVillages.length;
        info = allVillages.map(() => ({ cluster: -1, hits: 0, relic: false }));
        result.clusters.forEach((c, k) => {
            for (const [j, h] of c.hits) { info[j].cluster = k; info[j].hits = h; }
            for (const i of c.relics) info[i].relic = true;
        });
        const cards = [];
        result.clusters.forEach((c, k) => {
            const sw = '<span class="relc-swatch" style="background:' + COLORS.c[k] + '"></span>';
            cards.push(['<b>' + c.full + '</b>' + sw + CL_NAME[k] + ': villages with ' + tgt(o) + ' in range']);
            cards.push(['<b>' + c.partial + '</b>' + sw + CL_NAME[k] + ': villages with fewer']);
            cards.push(['<b>' + (c.full + c.partial ? (c.value / (c.full + c.partial)).toFixed(1) : '0') + '</b>' + sw + CL_NAME[k] + ': average relics in range' + (c.relics.length < o.relics ? ' (' + c.relics.length + ' relics placed)' : '')]);
        });
        cards.push(['<b>' + counting + '</b>Villages that count']);
        $('relc_stats').innerHTML = cards.map(([h]) => '<div class="relc-stat">' + h + '</div>').join('');

        const co = (i) => allVillages[i].x + '|' + allVillages[i].y;
        $('relc_lists').innerHTML = result.clusters.map((c, k) => {
            const benefit = [...c.hits.keys()].filter((j) => !counted || counted.has(allVillages[j].id)).sort((a, b) => c.hits.get(b) - c.hits.get(a));
            return '<h3 style="color:' + COLORS.c[k] + '">' + CL_NAME[k] + '</h3>' +
                list('relc_l' + k + 'r', 'Equip relics here (' + c.relics.length + ')', c.relics.map(co).join(' '), 2) +
                list('relc_l' + k + 'b', 'Villages in range, most relics first (' + benefit.length + ')', benefit.map(co).join(' '), 4);
        }).join('') + '<div class="relc-hint">Coordinates separated by a space.' + (result.clusters.some((c) => c.wasted) ? ' Some villages are in range of more relics than the target.' : '') + '</div>';

        $('relc_table').innerHTML = '<thead><tr><th>Cluster</th><th>Village</th><th class="num">In range</th><th class="num">Only this relic</th></tr></thead><tbody>' +
            result.clusters.map((c, k) => c.relics.map((i) => {
                const reach = result.cover[i].filter((j) => c.hits.has(j) && (!counted || counted.has(allVillages[j].id)));
                return '<tr><td><span class="relc-swatch" style="background:' + COLORS.c[k] + '"></span>' + CL_NAME[k] + '</td><td>' + esc(allVillages[i].name) + ' (' + co(i) + ')</td><td class="num">' + reach.length + '</td><td class="num">' + reach.filter((j) => c.hits.get(j) === 1).length + '</td></tr>';
            }).join('')).join('') + '</tbody>';

        const dot = (fill, stroke, r) => '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="' + (r || 5.5) + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="2.5"' : '') + '/></svg>';
        const star = (fill) => '<svg viewBox="0 0 20 20"><polygon points="10,1 12.5,7.2 19,7.6 14,11.8 15.6,18.3 10,14.8 4.4,18.3 6,11.8 1,7.6 7.5,7.2" fill="' + fill + '" stroke="#3e2b0d"/></svg>';
        $('relc_legend').innerHTML = result.clusters.map((c, k) =>
            '<span>' + star(COLORS.c[k]) + CL_NAME[k] + ' relic</span><span>' + dot(COLORS.c[k]) + tgt(o) + ' in range</span><span>' + dot(COLORS.bg, COLORS.c[k], 4.5) + 'fewer (stronger fill = more relics)</span>').join('') +
            '<span>' + dot(COLORS.other, null, 4) + 'No relic in range</span>' + (counted ? '<span>' + dot(COLORS.bg, COLORS.other, 3.5) + 'Not counted (outside the group)</span>' : '');
        zoom = 1; panX = 0; panY = 0; hoverIdx = null; pinnedIdx = null;
        countedSet = counted;
        drawMap(); updateDetail();
    }
    let countedSet = null;
    const tgt = (o) => o.target === o.relics ? 'all ' + o.relics : o.target + '+';
    function list(id, title, text, rows) {
        return '<div class="relc-list"><div class="relc-list-h"><b>' + esc(title) + '</b><input type="button" class="btn relc-copy" data-for="' + id + '" value="Copy"></div>' +
            '<textarea id="' + id + '" readonly rows="' + rows + '" spellcheck="false">' + esc(text) + '</textarea></div>';
    }

    function describe(i) {
        const v = allVillages[i], f = info[i], o = result.options;
        const parts = [esc(v.name) + ' (' + v.x + '|' + v.y + ')'];
        if (f.relic) parts.push('<b>Relic equipped here</b> (' + CL_NAME[f.cluster] + ')');
        if (f.cluster >= 0) parts.push(CL_NAME[f.cluster] + ': ' + f.hits + ' relic' + (f.hits === 1 ? '' : 's') + ' in range');
        else parts.push('No relic in range');
        if (countedSet && !countedSet.has(v.id)) parts.push('Not in the chosen group, so not counted');
        return parts;
    }
    function updateDetail() {
        const i = hoverIdx != null ? hoverIdx : pinnedIdx;
        $('relc_detail').innerHTML = i == null || !result ? 'Hover or click a village for details.' : describe(i).join('<br>');
    }

    function drawMap() {
        const canvas = $('relc_map'), ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx || !result || !allVillages.length) return;
        const o = result.options;
        const W = canvas.width, H = canvas.height, mg = { t: 14, r: 14, b: 26, l: 38 }, pw = W - mg.l - mg.r, ph = H - mg.t - mg.b;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const n of allVillages) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); }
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
        ctx.save(); ctx.beginPath(); ctx.rect(mg.l, mg.t, pw, ph); ctx.clip();

        const focus = hoverIdx != null ? hoverIdx : pinnedIdx;
        const focusCluster = focus != null ? info[focus].cluster : -1;
        // relic ranges: a soft disc per relic, outlined
        if ($('relc_rings').checked) {
            result.clusters.forEach((c, k) => {
                for (const i of c.relics) {
                    const { cx, cy } = P(allVillages[i].x, allVillages[i].y), rr = (o.range + 0.4) * scale;
                    ctx.globalAlpha = focusCluster >= 0 && focusCluster !== k ? 0.03 : 0.08;
                    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.fillStyle = COLORS.c[k]; ctx.fill();
                    ctx.globalAlpha = focusCluster >= 0 && focusCluster !== k ? 0.15 : 0.45;
                    ctx.strokeStyle = COLORS.c[k]; ctx.lineWidth = 1; ctx.stroke();
                }
            });
            ctx.globalAlpha = 1;
        }
        // villages: no relic in range first, then partial, then full, relics on top
        const order = allVillages.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
        function rank(i) { const f = info[i]; return f.relic ? 3 : f.cluster < 0 ? 0 : f.hits >= o.target ? 2 : 1; }
        for (const i of order) {
            const v = allVillages[i], f = info[i], { cx, cy } = P(v.x, v.y);
            const notCounted = countedSet && !countedSet.has(v.id);
            ctx.globalAlpha = focusCluster >= 0 && f.cluster !== focusCluster ? 0.25 : 1;
            if (f.relic) {
                ctx.beginPath();
                for (let s = 0; s < 10; s++) { const r = s % 2 ? 4.5 : 10, a = -Math.PI / 2 + (s * Math.PI) / 5; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
                ctx.closePath(); ctx.fillStyle = COLORS.c[f.cluster]; ctx.fill(); ctx.strokeStyle = COLORS.text; ctx.lineWidth = 1.2; ctx.stroke();
            } else if (f.cluster < 0 || notCounted) {
                ctx.beginPath(); ctx.arc(cx, cy, notCounted ? 3 : 3.2, 0, 2 * Math.PI);
                if (notCounted) { ctx.fillStyle = COLORS.bg; ctx.fill(); ctx.strokeStyle = f.cluster < 0 ? COLORS.other : COLORS.c[f.cluster]; ctx.lineWidth = 1.2; ctx.stroke(); }
                else { ctx.fillStyle = COLORS.other; ctx.fill(); }
            } else if (f.hits >= o.target) {
                ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, 2 * Math.PI); ctx.fillStyle = COLORS.c[f.cluster]; ctx.fill(); ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 1; ctx.stroke();
            } else {
                // fewer than the target: the more relics in range, the stronger the fill
                ctx.beginPath(); ctx.arc(cx, cy, 3.8, 0, 2 * Math.PI); ctx.fillStyle = COLORS.bg; ctx.fill();
                const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.1 + 0.75 * f.hits / o.target); ctx.fillStyle = COLORS.c[f.cluster]; ctx.fill(); ctx.globalAlpha = a;
                ctx.strokeStyle = COLORS.c[f.cluster]; ctx.lineWidth = 1.6; ctx.stroke();
            }
            if (i === hoverIdx || i === pinnedIdx) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 2 * Math.PI); ctx.strokeStyle = COLORS.hi; ctx.lineWidth = 2.5; ctx.stroke(); }
            ctx.globalAlpha = 1;
        }
        // cluster labels above each cluster's top relic; relic names when zoomed in
        ctx.font = 'bold 12px sans-serif';
        result.clusters.forEach((c, k) => {
            let top = null;
            for (const i of c.relics) if (!top || allVillages[i].y < top.y) top = allVillages[i];
            const { cx, cy } = P(top.x, top.y), text = CL_NAME[k], ty = cy - (o.range + 0.8) * scale;
            ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.strokeText(text, cx - 24, ty); ctx.fillStyle = COLORS.c[k]; ctx.fillText(text, cx - 24, ty);
        });
        if (zoom >= 2.5) {
            ctx.font = '11px sans-serif';
            for (const c of result.clusters) for (const i of c.relics) {
                const v = allVillages[i], { cx, cy } = P(v.x, v.y);
                ctx.lineWidth = 3; ctx.strokeStyle = COLORS.bg; ctx.strokeText(v.name, cx + 11, cy + 4); ctx.fillStyle = COLORS.text; ctx.fillText(v.name, cx + 11, cy + 4);
            }
        }
        ctx.restore();
    }
    (function mapEvents() {
        const canvas = $('relc_map'), tip = $('relc_tip');
        const pos = (e) => { const r = canvas.getBoundingClientRect(); return { mx: (e.clientX - r.left) * (canvas.width / r.width), my: (e.clientY - r.top) * (canvas.height / r.height) }; };
        const nearest = (mx, my) => { const t = canvas._t; if (!t) return null; let best = null, bd = 16; allVillages.forEach((n, i) => { const { cx, cy } = t.P(n.x, n.y), d = Math.hypot(mx - cx, my - cy); if (d < bd) { bd = d; best = i; } }); return best; };
        let drag = false, moved = false, sx = 0, sy = 0, px = 0, py = 0;
        canvas.addEventListener('mousemove', (e) => {
            if (drag || !result) return;
            const { mx, my } = pos(e), i = nearest(mx, my);
            if (i !== hoverIdx) { hoverIdx = i; drawMap(); updateDetail(); }
            if (i != null) {
                const w = canvas.parentElement.getBoundingClientRect(), f = info[i], o = result.options;
                tip.style.display = 'block'; tip.style.left = e.clientX - w.left + 14 + 'px'; tip.style.top = e.clientY - w.top - 8 + 'px';
                tip.textContent = allVillages[i].name + ' (' + allVillages[i].x + '|' + allVillages[i].y + ')' + (f.relic ? ' - relic' : '') + (f.cluster >= 0 ? ' - ' + CL_NAME[f.cluster] + ': ' + f.hits + ' relic' + (f.hits === 1 ? '' : 's') + ' in range' : '');
            } else tip.style.display = 'none';
        });
        canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; if (hoverIdx != null) { hoverIdx = null; drawMap(); updateDetail(); } });
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(30, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); drawMap(); }, { passive: false });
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
            if (!moved && e.target === canvas && result) { const { mx, my } = pos(e), i = nearest(mx, my); pinnedIdx = i != null ? (pinnedIdx === i ? null : i) : null; drawMap(); updateDetail(); }
        });
        canvas.addEventListener('dblclick', (e) => { e.preventDefault(); zoom = 1; panX = 0; panY = 0; drawMap(); });
    })();

    // ------------------------------------------------------------------ wiring
    $('relc_calc').addEventListener('click', calculate);
    $('relc_rings').addEventListener('change', drawMap);
    root.addEventListener('click', (e) => {
        const b = e.target;
        if (!b.classList || !b.classList.contains('relc-copy')) return;
        const box = $(b.getAttribute('data-for'));
        const done = () => { b.value = 'Copied'; setTimeout(() => { b.value = 'Copy'; }, 1200); };
        box.focus(); box.select();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(done, () => {});
        else { try { if (document.execCommand('copy')) done(); } catch (err) { /* the text stays selected for Ctrl+C */ } }
    });
    $('relc_close').addEventListener('click', (e) => { e.preventDefault(); root.style.display = 'none'; });
    window.__relicClusters = { show: () => { root.style.display = 'flex'; if (limiter.halted) onHalt(); }, planRelicClusters };

    // ------------------------------------------------------------------ start: read villages and groups
    (async function init() {
        if (limiter.halted) { msg(''); return onHalt(); }
        try {
            const all = await fetchOverview(0, 'your village list');
            await restoreGroup();
            allVillages = all.villages.sort((a, b) => a.name.localeCompare(b.name));
            groups = all.groups.filter((g) => g.id !== '0');
            $('relc_group').innerHTML = '<option value="0">All villages</option>' + groups.map((g) => '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>').join('');
            for (const [k, id] of [['relics', 'relc_relics'], ['range', 'relc_range'], ['target', 'relc_target'], ['spread', 'relc_spread']]) if (saved[k] > 0) $(id).value = saved[k];
            if (saved.aim === 'full') $('relc_aim').value = 'full';
            if (saved.group && groups.some((g) => g.id === saved.group)) $('relc_group').value = saved.group;
            ready = true; lock();
            msg(allVillages.length + ' villages and ' + groups.length + ' groups read.');
        } catch (e) {
            if (e.halt) msg(''); else msg(e.message, true);
        }
    })();
})();
