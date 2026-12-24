/*
 * Script Name: Delivery Planner
 * Version: 1.0.0
 * Last Updated: 2026-12-24
 * Author: higamy
 * Author Contact: higamy (Discord)
 * Needs: Premium Account and Account Manager
 *
 * Plans the Account Manager's trading routes that feed the villages where you mint coins: which villages send straight
 * to the mint, and which send to a village closer by that forwards. Shows the plan as a table and a map, and creates the
 * routes one press at a time.
 *
 * One press of the create button is one new trading route. Nothing is requested or created by itself, and nothing is
 * ever deleted. The Help tab in the script explains how to use it.
 *
 * CHANGE LOG
 * 1.0.0 - First version.
 */

/*--------------------------------------------------------------------------------------
 * This script can NOT be cloned and modified without permission from the script author.
 --------------------------------------------------------------------------------------*/
(function () {
    'use strict';

    // Run again on the same page: just show the window
    if (window.__higamyDeliveryPlanner) { window.__higamyDeliveryPlanner.show(); return; }
    if (typeof game_data === 'undefined' || !game_data.csrf || !game_data.link_base_pure) {
        alert('Run this script on a Tribal Wars game page while you are logged in.');
        return;
    }

    // @include ../kit/ui.js
    // @include ../kit/game.js
    // @include deliveryPlanner.core.js

    // ==================================================================== fixed choices behind the plan
    const ROUTE_TIME = '0.001';     // "time" of a recurring route: it fires about every 2 minutes if it can
    const CHUNKS = 3;               // a delivery uses a third of the village's merchants, so three are on the road at once
    const COIN_RATIO = [28, 30, 25];    // wood, clay and iron in one coin
    const HEADROOM = 1.15;          // plan for 15% more packs than entered, so villages that only just keep up get a stop too
    const MIN_SAVING = 2;           // the trip to a stop must be at least this many fields shorter than to the mint
    const MAX_DETOUR = 1.15;        // and the path through the stop at most 15% longer than the straight line to the mint

    // ==================================================================== the window
    const HELP = [
        ['What it does',
            '<p>The Account Manager can send resources to your mint village by itself, along trading routes. Setting up hundreds of them by hand takes hours, and villages far from the mint cannot send often enough. This script plans the whole network and creates it with one press per route.</p>' +
            '<ul><li>Villages that can keep up send <b>straight to the mint</b>.</li>' +
            '<li>Villages that are too far away send to a <b>stop</b>: a village closer to the mint with merchants to spare, which forwards everything.</li>' +
            '<li>If you have more villages than routes, the villages nearest the mint get no route. You empty those by hand.</li></ul>'],
        ['How to use it',
            '<ol><li>In <b>Settings</b>, press <b>Read my villages</b>. You only need to do this the first time, or when your villages or groups have changed.</li>' +
            '<li>Choose each mint village and the group of villages that send to it. If you have no groups, choose All villages.</li>' +
            '<li>Check the other settings and press <b>Plan the network</b>. This only reads from the game.</li>' +
            '<li>Look at the plan and the map. Change the settings and plan again as often as you like.</li>' +
            '<li>Press <b>Create next route</b> once for each route. While that button is selected, Enter does the same.</li></ol>' +
            '<p>Routes that already exist are skipped, so you can stop at any time and go on later: plan again, and it carries on where you were.</p>'],
        ['The settings',
            '<ul><li><b>Each delivery</b>: equal amounts of wood, clay and iron, or the proportion a coin needs.</li>' +
            '<li><b>Resource packs used per day</b>: how much you add with packs, in % of the warehouse, on top of what the mines make. Enter 0 if you use none.</li>' +
            '<li><b>Most routes</b>: the most trading routes you may have, including those that exist already.</li>' +
            '<li><b>Overnight</b>: for when you are away and use no more packs. Plans to empty what the villages hold now, and gives routes to the villages with the most to send.</li>' +
            '<li><b>Fine tuning</b>: how long you sleep and how often you pull by hand (these decide which villages can do without a route), your mine production bonus, merchant speed (filled in from the world settings), whether to plan as if every village had market 25 and warehouse 30, and how often the script checks that the routes really exist.</li></ul>'],
        ['Good to know',
            '<ul><li>Each delivery uses a third of the village\'s merchants, so three deliveries are on the road at the same time.</li>' +
            '<li>A route only sends when the village has the full amount and enough merchants.</li>' +
            '<li>The script never deletes a route. If you have old routes that do not fit the new plan, delete them yourself in the Account Manager first.</li>' +
            '<li>Routes that forward are created before the routes that feed them, so nothing piles up while you are still creating.</li>' +
            '<li>Your settings are remembered in this browser. Nothing is sent anywhere except to the game.</li></ul>'],
        ['If it stops',
            '<p>If a request fails, or a route does not show up in the route list, the script stops completely and says why. Nothing is tried again. Refresh the page, run the script again and plan again: routes that exist are skipped.</p>'],
        ['What you need', '<p>A Premium Account, because the script reads the Premium overviews, and the Account Manager, because it creates the Account Manager\'s trading routes. It works with the desktop version of the game.</p>'],
    ];
    const ui = higamyUI({ id: 'hgdp', name: 'Delivery Planner', version: '1.0.0', needs: 'Needs a Premium Account and the Account Manager', help: HELP, onClose: () => game.setClosed(true) });
    const game = higamyGame(ui, 'deliveryplanner');
    const { $, esc, fmt } = ui;
    const millions = (n) => (n / 1e6).toFixed(1) + 'M';
    const coordOf = (v) => v.x + '|' + v.y;
    const place = (v) => v.name + ' (' + coordOf(v) + ')';
    const LISTS = [['send', 'Send resources'], ['recv', 'Receive resources'], ['none', 'No route']];

    ui.build([
        { key: 'main', label: 'Plan and create', html:
            ui.empty('noplan', 'There is no plan yet. Check your settings, then press <b>Plan the network</b>.') +
            '<div class="hg-pane"' + ui.idAttr('plan') + ' hidden><div class="hg-stats"' + ui.idAttr('stats') + '></div>' +
            ui.goPanel('Create next route', 'One press, one route. Nothing is created by itself.', ui.button('check', 'Check the route list')) +
            ui.section('Routes', '<div class="hg-scroll"' + ui.idAttr('routes') + '></div>') + '</div>' },
        { key: 'map', label: 'Map', html: ui.mapHtml },
        { key: 'villages', label: 'Villages', html:
            LISTS.map(([key, title]) => ui.section('<span' + ui.idAttr(key + '_h') + '>' + title + '</span>', '<div class="hg-line" style="margin-bottom:6px">' + ui.button(key + '_copy', 'Copy') + '<span class="hg-help">Coordinates, separated by spaces</span></div><textarea rows="3" readonly spellcheck="false" aria-label="' + title + '"' + ui.idAttr(key) + '></textarea>')).join('') +
            ui.section('Villages without a route', '<div class="hg-scroll"' + ui.idAttr('manual') + '></div>') },
        { key: 'settings', label: 'Settings', html:
            ui.section('Your mints', game.mintsHtml) +
            ui.section('The routes',
                ui.field({ id: 'split', type: 'radio', label: 'Each delivery', value: 'equal', options: [['equal', 'Equal amounts of wood, clay and iron'], ['coin', 'The proportion of a coin (' + COIN_RATIO.join(' : ') + ')']] }) +
                ui.field({ id: 'packs', type: 'number', label: 'Resource packs used per day', value: 300, min: 0, unit: '% of the warehouse' }) +
                ui.field({ id: 'max', type: 'number', label: 'Most routes', value: 250, min: 1, unit: 'routes' }) +
                ui.field({ id: 'night', type: 'checkbox', label: 'Overnight: I use no more packs, empty what the villages hold now' })) +
            ui.more('Fine tuning',
                ui.field({ id: 'sleep', type: 'number', label: 'Sleep per day', value: 8, min: 0, max: 23, step: 0.5, unit: 'hours', help: 'Villages without a route are not emptied while you sleep. Overnight mode plans for this many hours.' }) +
                ui.field({ id: 'pull', type: 'number', label: 'Villages without a route are emptied by hand every', value: 30, min: 1, unit: 'minutes' }) +
                ui.field({ id: 'bonus', type: 'number', label: 'Mine production bonus', value: 20, min: 0, max: 300, unit: '%', help: 'Premium bonus, flags and similar, on top of the mine level.' }) +
                ui.field({ id: 'speed', type: 'number', label: 'Merchants need', min: 0.01, step: 0.01, unit: 'minutes per field', help: 'Filled in from the world settings.' }) +
                ui.field({ id: 'verify', type: 'number', label: 'Check that the routes exist after every', value: 10, min: 1, max: 50, unit: 'routes', help: 'The first and the last route are always checked.' }) +
                ui.field({ id: 'assume', type: 'checkbox', label: 'Plan as if every village had market 25 and warehouse 30' })) +
            '<div class="hg-line">' + ui.button('calc', 'Plan the network', true) + '<span' + ui.idAttr('msg') + ' role="status"></span></div>' },
    ]);

    // ==================================================================== state
    let plan = null;                // the network, with .create = the routes in the order they are created
    let queue = [], sent = [];      // routes still to create; routes sent and not yet seen in the route list
    let checkedOnce = false, tooMany = '';
    const saved = game.load('settings') || {};
    const numberIds = ['packs', 'max', 'sleep', 'pull', 'bonus', 'speed', 'verify'];
    const radio = (value) => ui.root.querySelector('input[name="hgdp_split"][value="' + value + '"]');
    const hasPremium = game.hasFeature('Premium'), hasManager = game.hasFeature('AccountManager'), canUse = hasPremium && hasManager;
    const mints = game.mintSettings((world) => {
        if (!$('speed').value) $('speed').value = world.minutesPerField;
        const seen = game.seenBonus(world, mints.villages());
        if (saved.bonus == null && seen != null) $('bonus').value = seen;
    });

    // Every button that can lead to a request is switched on and off here, and nowhere else.
    function refresh() {
        const off = game.stopped() || !canUse;
        $('mread').disabled = off;
        $('calc').disabled = off || !mints.ready();
        $('go').disabled = off || !plan || !queue.length || !!tooMany;
        $('check').disabled = off || !plan;
    }
    game.onChange(() => { refresh(); renderCreating(); });

    // ==================================================================== trading routes in the game
    const routeKey = (r) => coordOf(r.from) + '>' + coordOf(r.to);
    const routeName = (r) => r.from.name + ' to ' + r.to.name;
    function parseRoutes(doc) {
        const coord = (cell) => { const m = [...cell.textContent.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop(); return m ? m[1] + '|' + m[2] : ''; };
        const amount = (cell, type) => { const icon = cell.querySelector('.icon.header.' + type); return icon ? game.toInt(icon.parentElement.textContent) : 0; };
        return [...doc.querySelectorAll('input[name="trading_routes[]"]')].map((box) => {
            const c = box.closest('tr').cells;
            return { key: coord(c[1]) + '>' + coord(c[2]), amounts: ['wood', 'stone', 'iron'].map((t) => amount(c[3], t)).join('/') };
        });
    }
    // The route list of the Account Manager, for all villages; afterwards your own group is selected again
    async function readRoutes(doing) {
        game.useGroup('0');
        const doc = game.toDoc((await game.request(game_data.link_base_pure + 'am_market&group=0', doing)).text);
        if (!doc.querySelector('form[name="market"]')) throw game.wrongPage(doing);
        await game.restoreGroup();
        return parseRoutes(doc);
    }
    // One new route: the same request as the "new trading route" form of the game, sent from the sending village.
    // The game answers with a redirect that is not followed, so that one press stays one request. Whether the route
    // exists is then seen in the route list.
    async function postRoute(r) {
        const doing = 'creating the route ' + routeName(r), body = new URLSearchParams();
        const fields = {
            start_x: r.from.x, start_y: r.from.y, start_input_target: coordOf(r.from), target_x: r.to.x, target_y: r.to.y, target_input_target: coordOf(r.to),
            'resources[wood]': r.wood, 'resources[stone]': r.clay, 'resources[iron]': r.iron,
        };
        for (const name in fields) body.append(name, fields[name]);
        for (let day = 1; day <= 7; day++) body.append('days[' + day + ']', 1);
        body.append('is_recurring', 1); body.append('time', ROUTE_TIME); body.append('is_arrival_time', 1); body.append('h', game_data.csrf);
        const { res, text } = await game.request(game_data.link_base_pure.replace(/village=\d+/, 'village=' + r.from.id) + 'am_market&trading_routes&action=new&mode=market', doing,
            { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(), redirect: 'manual' });
        if (res.type === 'opaqueredirect') return;
        const doc = game.toDoc(text), error = doc.querySelector('.error_box');
        if (error) throw game.halt('The game refused the route ' + routeName(r) + ': "' + error.textContent.trim().replace(/\s+/g, ' ') + '"');
        if (!doc.querySelector('form[name="market"]')) throw game.wrongPage(doing);
    }

    // ==================================================================== step 1: plan
    function readSettings() {
        const s = { split: radio('coin').checked ? 'coin' : 'equal', night: $('night').checked, assume: $('assume').checked };
        for (const id of numberIds) s[id] = parseFloat($(id).value);
        const wrong = mints.problem() ||
            (!(s.packs >= 0) ? 'Enter how many resource packs you use per day (0 or more).' : null) ||
            (!(s.max >= 1) ? 'Enter how many routes you may have (1 or more).' : null) ||
            (!(s.sleep >= 0 && s.sleep < 24) ? 'Sleep per day must be from 0 to under 24 hours (under Fine tuning).' : null) ||
            (s.night && !(s.sleep > 0) ? 'Overnight mode plans for the hours you sleep. Enter them under Fine tuning.' : null) ||
            (!(s.speed > 0) ? 'Enter how many minutes merchants need per field (under Fine tuning).' : null) ||
            (!(s.pull > 0 && s.bonus >= 0 && s.verify >= 1) ? 'Check the numbers under Fine tuning.' : null);
        if (wrong) throw new Error(wrong);
        s.max = Math.floor(s.max); s.verify = Math.min(50, Math.floor(s.verify));
        return s;
    }
    async function makePlan() {
        const s = readSettings();
        mints.remember();
        game.save('settings', s);
        const now = await mints.readNow();
        ui.message('Reading the mine levels…');
        const mines = await game.readMines(now.senders.map((v) => v.id)), world = game.knownWorld() || { speed: 1, baseProd: 30 };
        ui.message('Reading the routes that already exist…');
        const existing = await readRoutes('reading the routes that already exist');

        const senders = now.senders.map((v) => {
            // Overnight takes the villages as they are; otherwise the setting decides
            const at = s.assume && !s.night ? maxLevelStats(v) : { mer: v.merchants, cap: v.capacity }, prodBy = game.production(v, mines, world, s.bonus);
            return { id: v.id, name: v.name, x: v.x, y: v.y, mint: v.mint, mer: at.mer, cap: at.cap, stock: v.stock, prodBy, prod: (prodBy[0] + prodBy[1] + prodBy[2]) / 1000 };
        });
        const made = planNetwork(senders, now.mints, {
            packsPct: s.packs, mpf: s.speed, maxRoutes: s.max, chunks: CHUNKS, ratio: s.split === 'coin' ? COIN_RATIO : [1, 1, 1], headroom: HEADROOM, minSave: MIN_SAVING, detour: MAX_DETOUR,
            pullEveryMin: s.pull, awakeFrac: (24 - s.sleep) / 24, fromStock: s.night, hours: s.night ? s.sleep : 24,
        });
        if (!made.routes.length) throw new Error(s.night ? 'No village holds enough for a delivery, so there is nothing to plan.' : 'No routes could be planned: the villages have too few merchants.');
        plan = Object.assign(made, { mints: now.mints, settings: s });
        plan.routes.forEach((r) => { r.state = ''; });
        sent = []; checkedOnce = false;
        $('log').textContent = '';
        compare(existing, true);
        renderPlan();
        ui.message('');
        ui.showTab('main');
        refresh();
        if (!$('go').disabled) $('go').focus();
    }
    // Which planned routes exist already, and which are still to be created
    function compare(existing, first) {
        const have = new Map(existing.map((x) => [x.key, x])), planned = new Set(plan.routes.map(routeKey));
        let differ = 0;
        for (const r of plan.routes) {
            const there = have.get(routeKey(r));
            if (!there) { r.state = ''; continue; }
            const other = there.amounts !== [r.wood, r.clay, r.iron].join('/');
            if (other) differ++;
            if (r.state !== 'created') r.state = other ? 'exists, other amounts' : 'exists';
        }
        queue = plan.routes.filter((r) => !r.state);
        const others = existing.filter((x) => !planned.has(x.key)).length;
        ui.log((first ? '' : 'Checked: ') + existing.length + ' routes exist, ' + (plan.routes.length - queue.length) + ' of them from this plan' + (differ ? ' (' + differ + ' with other amounts, left as they are)' : '') + '. ' + queue.length + ' to create.');
        if (others) ui.log(others + (others === 1 ? ' existing route is' : ' existing routes are') + ' not part of this plan and will keep running.', true);
        tooMany = existing.length + queue.length > plan.settings.max
            ? 'Creating ' + queue.length + ' more would make ' + (existing.length + queue.length) + ' routes, and you allow ' + plan.settings.max + '. Delete the ' + others + ' routes that are not in this plan in the Account Manager, then plan again.' : '';
    }

    // ==================================================================== step 2: create
    // One press = one route. Nothing here repeats by itself, and any failure stops everything.
    async function createNext() {
        if ($('go').disabled) return;
        await game.action(async () => {
            const r = queue[0];
            await postRoute(r);
            queue.shift();
            r.state = 'sent';
            sent.push(r);
            ui.log(routeName(r) + ': sent');
            if (!checkedOnce || sent.length >= plan.settings.verify || !queue.length) confirmSent(await readRoutes('checking the route ' + routeName(r)));
        }, true);
    }
    // Every route that was sent must be in the route list. If one is not, the game did not create it: stop.
    function confirmSent(existing) {
        const have = new Set(existing.map((x) => x.key)), missing = sent.filter((r) => !have.has(routeKey(r)));
        for (const r of sent) r.state = have.has(routeKey(r)) ? 'created' : 'missing';
        const found = sent.length - missing.length;
        sent = [];
        if (missing.length) throw game.halt('The route ' + routeName(missing[0]) + (missing.length > 1 ? ' and ' + (missing.length - 1) + ' more were sent, but are' : ' was sent, but is') + ' not in the route list.');
        checkedOnce = true;
        if (found) ui.log(found === 1 ? 'The route is in the route list.' : found + ' routes are in the route list.');
    }
    const checkList = () => game.action(async () => {
        const existing = await readRoutes('checking the route list');
        confirmSent(existing);
        compare(existing, false);
    }, true);

    // ==================================================================== showing the plan
    const ROLES = {
        manual: { label: 'No route', color: '#7b6a5c', shape: 'ring', size: 4.5 },
        direct: { label: 'Sends straight to the mint', color: '#2a78d6', shape: 'dot', size: 5 },
        feeder: { label: 'Sends to a stop', color: '#eb6834', shape: 'dot', size: 5.5 },
        stop: { label: 'Stop: receives and forwards', color: '#1baf7a', shape: 'diamond', size: 8 },
        mint: { label: 'Mint village', color: '#f0c800', shape: 'star', size: 14 },
    };
    const TYPE = { stop: 'Stop', direct: 'Direct', feeder: 'To a stop' };
    let byId = new Map();
    const pathOf = (n) => { const path = [n]; for (let c = n; c.route && path.length < 20;) { c = byId.get(c.route.to.id); path.push(c); } return path; };
    const feeding = (n) => { const all = [], open = n.from.slice(); while (open.length) { const f = open.pop(); all.push(f); open.push(...f.from); } return all; };
    const describe = (n) => {
        const r = n.route, lines = ['<b>' + esc(n.name) + '</b> (' + coordOf(n) + '), ' + ROLES[n.role].label.toLowerCase() + (n.dm == null ? '' : ', ' + n.dm.toFixed(1) + ' fields from its mint')];
        if (r) lines.push('Each delivery: ' + fmt(r.wood) + ' wood, ' + fmt(r.clay) + ' clay, ' + fmt(r.iron) + ' iron with ' + r.k + ' merchants over ' + r.hop.toFixed(1) + ' fields. Path: ' + pathOf(n).map((p) => esc(p.name)).join(' &rarr; '));
        if (n.role === 'manual') lines.push(plan.settings.night ? 'Has the least to send, so it gets no route tonight.' : 'Close to the mint: empty it by hand.');
        if (n.from.length) lines.push('Receives from ' + n.from.length + (n.from.length === 1 ? ' village' : ' villages') + (n.role === 'mint' ? '' : ': ' + n.from.map((f) => esc(f.name)).join(', ')));
        return lines.join('<br>');
    };
    const map = ui.villageMap({
        roles: ROLES, describe,
        related: (n) => { const path = pathOf(n), before = feeding(n); return { nodes: new Set(path.concat(before).map((x) => x.id)), edges: new Set(path.slice(0, -1).concat(before).map((x) => x.edge)) }; },
    });
    function renderPlan() {
        const st = plan.stats, s = plan.settings;
        $('noplan').hidden = true; $('plan').hidden = false;
        $('stats').innerHTML = ui.stats([[st.routes + ' of ' + s.max, 'Routes used'], [st.direct, 'Send straight to the mint'], [st.feeders, 'Send to a stop'], [st.stops, 'Stops'], [st.manual, 'Without a route']].concat(s.night
            ? [[millions(st.toSend), 'To send, with ' + s.sleep + ' h of mines'], [millions(st.sent) + ' (' + st.estimate.toFixed(0) + '%)', 'Sent in ' + s.sleep + ' h (estimate)']]
            : [[st.estimate.toFixed(0) + '%', 'Of your resources reach the mint (estimate)']]));
        ui.table('routes', [['#', 1], ['Status'], ['From'], ['To'], ['Type'], ['Wood / clay / iron', 1], ['Merchants', 1], ['Fields', 1]],
            plan.routes.map((r, n) => [n + 1, '', place(r.from), place(r.to), TYPE[r.role], [r.wood, r.clay, r.iron].map(fmt).join(' / '), r.k, r.hop.toFixed(1)]));
        // villages
        const none = plan.manual.concat(plan.unroutable), receivers = [...new Set(plan.mints.map(coordOf).concat(plan.routes.filter((r) => !r.toMint).map((r) => coordOf(r.to))))];
        const coords = { send: plan.routes.map((r) => coordOf(r.from)), recv: receivers, none: none.map(coordOf) };
        for (const [key, title] of LISTS) { $(key + '_h').textContent = title + ' (' + coords[key].length + ')'; $(key).value = coords[key].join(' '); }
        ui.table('manual', [['Village'], ['Mint'], ['Fields to the mint', 1], ['Merchants', 1], ['Why']], none.map((v) => {
            const mint = plan.mints[v.mint], few = plan.unroutable.includes(v);
            return [place(v), mint.name, Math.hypot(v.x - mint.x, v.y - mint.y).toFixed(1), v.mer, few ? 'Too few merchants for a route' : s.night ? 'Has the least to send' : 'Close to the mint: empty it by hand'];
        }));
        // map
        const node = (v, role, more) => Object.assign({ id: v.id, name: v.name, x: v.x, y: v.y, role, from: [] }, more);
        const nodes = plan.mints.map((m) => node(m, 'mint')).concat(plan.routes.map((r) => node(r.from, r.role, { route: r, dm: r.from.dm })), plan.manual.map((v) => node(v, 'manual', { dm: v.dm })));
        byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
            if (!n.route) continue;
            const relay = n.role !== 'direct';
            byId.get(n.route.to.id).from.push(n);
            n.edge = { from: n.id, to: n.route.to.id, color: ROLES[n.role].color, width: n.role === 'stop' ? 2.6 : relay ? 1.8 : 1, alpha: relay ? 0.85 : 0.3, arrow: relay };
        }
        const edges = nodes.filter((n) => n.edge).map((n) => n.edge);
        map.set(nodes, edges.filter((e) => !e.arrow).concat(edges.filter((e) => e.arrow)));
        renderCreating();
    }
    function renderCreating() {
        if (!plan) return;
        const n = plan.routes.length, stopped = game.stopped(), r = queue[0], unseen = sent.length;
        ui.progress(n - queue.length, n);
        $('status').textContent = (n - queue.length) + ' of ' + n + ' routes exist' + (unseen ? ' (' + unseen + ' still to be checked)' : '') + '.';
        const look = { created: 'done', sent: 'sent', missing: 'bad' };
        ui.rowsOf('routes').forEach((tr, i) => {
            const x = plan.routes[i], isNext = x === r && !tooMany;
            ui.markRow('routes', tr, look[x.state] || (x.state ? 'old' : isNext ? (stopped ? 'bad' : 'next') : ''), x.state || (isNext ? (stopped ? 'stopped' : 'next') : ''));
        });
        const next = $('next');
        next.className = 'hg-next' + (tooMany && !stopped ? ' hg-bad' : '');
        if (stopped) next.textContent = '';
        else if (tooMany) next.textContent = tooMany;
        else if (!r) next.innerHTML = '<b>All routes of this plan exist.</b><br>You can check them in the Account Manager.';
        else next.innerHTML = '<b>' + esc(place(r.from)) + ' &rarr; ' + esc(place(r.to)) + '</b><br>' + fmt(r.wood) + ' wood, ' + fmt(r.clay) + ' clay, ' + fmt(r.iron) + ' iron each time';
    }

    // ==================================================================== start (reads nothing from the game)
    for (const id of numberIds) if (saved[id] != null) $(id).value = saved[id];
    if (saved.split === 'coin') radio('coin').checked = true;
    if (saved.assume) $('assume').checked = true;
    if (!$('speed').value && game.knownWorld()) $('speed').value = game.knownWorld().minutesPerField;
    $('mread').addEventListener('click', () => game.action(async () => { ui.message('Reading your villages…'); await mints.readAgain(); ui.message(''); }));
    $('calc').addEventListener('click', () => game.action(makePlan));
    $('check').addEventListener('click', checkList);
    ui.onPress($('go'), createNext);
    LISTS.forEach(([key]) => ui.copyButton($(key + '_copy'), $(key)));
    ui.showTab('settings');
    refresh();
    if (!canUse) ui.stop('Delivery Planner needs ' + (hasPremium ? 'the Account Manager' : 'a Premium Account'), hasPremium ? 'It creates the Account Manager\'s trading routes, and the Account Manager is not active on this account.' : 'It reads the Premium overviews, and Premium is not active on this account.');
    game.showStop();
    window.__higamyDeliveryPlanner = { show() { game.setClosed(false); ui.show(); game.showStop(); } };
})();
