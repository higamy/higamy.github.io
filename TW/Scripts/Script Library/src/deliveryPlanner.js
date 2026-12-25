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
 * Running the script reads your villages and groups. After that, one press of the create button is one new trading route.
 * Nothing is created by itself, and nothing is ever deleted. The Help tab in the script explains how to use it.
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
    if (game_data.device && game_data.device !== 'desktop') {
        alert('This script reads the desktop version of the game. Switch to it and run the script again.');
        return;
    }

    // @include ../kit/ui.js
    // @include ../kit/game.js
    // @include deliveryPlanner.core.js

    // ==================================================================== fixed choices behind the plan
    const ROUTE_TIME = '0.001';     // "time" of a recurring route: it fires about every 2 minutes if it can
    const MAX_ROUTES = 250;         // the most trading routes the game allows
    const CHECK_EVERY = 10;         // after this many new routes, check that they are in the route list (also after the first and the last)
    const MAX_PARTS = 20;           // the most deliveries a village's merchants can be split into; more only slows them down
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
            '<li>The game allows ' + MAX_ROUTES +
                ' routes. If you have more villages than that, the ones nearest the mint get no route. You empty those by hand.</li></ul>'],
        ['How to use it',
            '<ol><li>Run the script. It reads your villages and groups first, which takes a moment.</li>' +
            '<li>In <b>Settings</b>, choose each mint village and the group of villages that send to it. If you have no groups, choose All villages.</li>' +
            '<li>Check the other settings and press <b>Plan the network</b>.</li>' +
            '<li>Look at the plan and the map. Change the settings and plan again as often as you like.</li>' +
            '<li>Press <b>Create next route</b> once for each route. While that button is selected, Enter does the same.</li></ol>' +
            '<p>Routes that already exist are skipped, so you can stop at any time and go on later: plan again, and it carries on where you were.</p>'],
        ['The settings',
            '<ul><li><b>Each delivery</b>: in coin ratio, so everything that arrives can be minted, or equal amounts of wood, clay and iron.</li>' +
            '<li><b>Split each village\'s merchants into</b>: how many deliveries the merchants of a village are divided over. With 3, each delivery uses a third of them, so three can be on the road at the same time. A village only sends when it holds the full amount of a delivery, so with more, smaller deliveries, villages with few resources can still send. The drawback is that full villages empty slightly slower than with bigger deliveries, because a route sends one delivery about every 2 minutes.</li>' +
            '<li><b>Resource packs used per day</b>: how much you add with packs, in % of the warehouse. The plan counts this together with what your villages hold now and what their mines make in a day. The more packs you use, the less the resources you hold now matter. Enter 0 if you use none.</li>' +
            '<li><b>Only deliver direct to mint village</b>: no stops. Simpler, but villages far from the mint may not keep up when you use many packs.</li>' +
            '<li><b>Fine tuning</b>: how often you empty the villages without a route by hand, and how long you sleep, because nobody empties them then. If you use many packs, this can change which villages become stops. Also your mine production bonus, merchant speed (filled in from the world settings), and whether to plan as if every village had market 25 and warehouse 30.</li></ul>'],
        ['Good to know',
            '<ul><li>A route only sends when the village has the full amount and enough merchants.</li>' +
            '<li>The script checks that new routes really exist: after the first one, after every ' + CHECK_EVERY + ', and after the last.</li>' +
            '<li>The script never deletes a route. If you have old routes that do not fit the new plan, delete them yourself in the Account Manager first.</li>' +
            '<li>Routes that forward are created before the routes that feed them, so nothing piles up while you are still creating.</li>' +
            '<li>Your settings are remembered in this browser.</li></ul>'],
        ['If it stops',
            '<p>If a request fails, or a route does not show up in the route list, the script stops completely and says why. Nothing is tried again. Refresh the page, run the script again and plan again: routes that exist are skipped.</p>'],
        ['What you need', '<p>A Premium Account, because the script reads the Premium overviews, and the Account Manager, because it creates the Account Manager\'s trading routes. It works with the desktop version of the game.</p>'],
    ];
    const ui = higamyUI({ id: 'hgdp', name: 'Delivery Planner', version: '1.0.0', needs: 'Needs a Premium Account and the Account Manager',
        help: HELP, onClose: () => game.setClosed(true) });
    const game = higamyGame(ui, 'deliveryplanner');
    const { $, esc, fmt } = ui;
    const coordOf = (v) => v.x + '|' + v.y;
    const place = (v) => v.name + ' (' + coordOf(v) + ')';
    const LISTS = [['send', 'Send resources'], ['recv', 'Receive resources'], ['none', 'No route']];

    ui.build([
        { key: 'main', label: 'Plan and create', html:
            ui.empty('noplan', 'There is no plan yet. Check your settings, then press <b>Plan the network</b>.') +
            '<div class="hg-pane"' + ui.idAttr('plan') + ' hidden><div class="hg-stats"' + ui.idAttr('stats') + '></div>' +
            ui.goPanel('Create next route', ui.button('check', 'Check the route list')) +
            ui.section('Routes', '<div class="hg-scroll"' + ui.idAttr('routes') + '></div>') + '</div>' },
        { key: 'map', label: 'Map', html: ui.mapHtml },
        { key: 'villages', label: 'Villages', html:
            LISTS.map(([key, title]) => ui.section('<span' + ui.idAttr(key + '_h') + '>' + title + '</span>',
                '<div class="hg-line" style="margin-bottom:6px">' + ui.button(key + '_copy', 'Copy') +
                '<span class="hg-help">Coordinates, separated by spaces</span></div><textarea rows="3" readonly spellcheck="false" aria-label="' +
                title + '"' + ui.idAttr(key) + '></textarea>')).join('') +
            ui.section('Villages without a route', '<div class="hg-scroll"' + ui.idAttr('manual') + '></div>') },
        { key: 'settings', label: 'Settings', html:
            ui.section('Your mints', game.mintsHtml) +
            ui.section('The routes',
                ui.field({ id: 'split', type: 'radio', label: 'Each delivery', value: 'coin',
                    options: [['coin', 'Coin ratio (' + COIN_RATIO.join(' : ') + ')'], ['equal', 'Equal amounts of wood, clay and iron']] }) +
                ui.field({ id: 'parts', type: 'number', label: 'Split each village\'s merchants into', value: 3, min: 1, max: MAX_PARTS,
                    unit: 'deliveries', help: 'More: villages with few resources can still send. Fewer: full villages empty slightly faster.' }) +
                ui.field({ id: 'packs', type: 'number', label: 'Resource packs used per day', value: 100, min: 0, unit: '% of the warehouse' }) +
                ui.field({ id: 'direct', type: 'checkbox', label: 'Only deliver direct to mint village',
                    help: 'No village forwards for another one.' })) +
            ui.more('Fine tuning',
                ui.field({ id: 'pull', type: 'number', label: 'Villages without a route are emptied by hand every', value: 30, min: 1,
                    unit: 'minutes', help: 'While you are awake.' }) +
                ui.field({ id: 'sleep', type: 'number', label: 'Sleep per day', value: 8, min: 0, max: 23, step: 0.5, unit: 'hours',
                    help: 'Villages without a route are not emptied during this time.' }) +
                ui.field({ id: 'bonus', type: 'number', label: 'Mine production bonus', value: 20, min: 0, max: 300, unit: '%',
                    help: 'Premium bonus, flags and similar, on top of the mine level.' }) +
                ui.field({ id: 'speed', type: 'number', label: 'Merchants need', min: 0.01, step: 0.01, unit: 'minutes per field',
                    help: 'Filled in from the world settings.' }) +
                ui.field({ id: 'assume', type: 'checkbox', label: 'Plan as if every village had market 25 and warehouse 30' })) +
            '<div class="hg-line">' + ui.button('calc', 'Plan the network', true) + '<span' + ui.idAttr('msg') + ' role="status"></span></div>' },
    ]);

    // ==================================================================== state
    let plan = null;                // the network, with .create = the routes in the order they are created
    let queue = [], sent = [];      // routes still to create; routes sent and not yet seen in the route list
    let checkedOnce = false, tooMany = '';
    const saved = game.load('options') || {};
    const numberIds = ['parts', 'packs', 'pull', 'sleep', 'bonus', 'speed'];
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
        const amount = (cell, type) => {
            const icon = cell.querySelector('.icon.header.' + type);
            return icon ? game.toInt(icon.parentElement.textContent) : 0;
        };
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
            start_x: r.from.x, start_y: r.from.y, start_input_target: coordOf(r.from), target_x: r.to.x, target_y: r.to.y,
                target_input_target: coordOf(r.to),
            'resources[wood]': r.wood, 'resources[stone]': r.clay, 'resources[iron]': r.iron,
        };
        for (const name in fields) body.append(name, fields[name]);
        for (let day = 1; day <= 7; day++) body.append('days[' + day + ']', 1);
        body.append('is_recurring', 1); body.append('time', ROUTE_TIME); body.append('is_arrival_time', 1); body.append('h', game_data.csrf);
        const { res, text } = await game.request(game_data.link_base_pure.replace(/village=\d+/, 'village=' + r.from.id) +
            'am_market&trading_routes&action=new&mode=market', doing,
            { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(), redirect: 'manual' });
        if (res.type === 'opaqueredirect') return;
        const doc = game.toDoc(text), error = doc.querySelector('.error_box');
        if (error) throw game.halt('The game refused the route ' + routeName(r) + ': "' + error.textContent.trim().replace(/\s+/g, ' ') + '"');
        if (!doc.querySelector('form[name="market"]')) throw game.wrongPage(doing);
    }

    // ==================================================================== step 1: plan
    function readSettings() {
        const s = { split: radio('coin').checked ? 'coin' : 'equal', direct: $('direct').checked, assume: $('assume').checked };
        for (const id of numberIds) s[id] = parseFloat($(id).value);
        const wrong = mints.problem() ||
            (!(Number.isInteger(s.parts) && s.parts >= 1 && s.parts <= MAX_PARTS)
                ? 'Merchants can be split into 1 to ' + MAX_PARTS + ' deliveries, in whole numbers.' : null) ||
            (!(s.packs >= 0) ? 'Enter how many resource packs you use per day (0 or more).' : null) ||
            (!(s.speed > 0) ? 'Enter how many minutes merchants need per field (under Fine tuning).' : null) ||
            (!(s.sleep >= 0 && s.sleep < 24) ? 'Sleep per day must be from 0 to under 24 hours (under Fine tuning).' : null) ||
            (!(s.pull > 0 && s.bonus >= 0) ? 'Check the numbers under Fine tuning.' : null);
        if (wrong) throw new Error(wrong);
        return s;
    }
    async function makePlan() {
        const s = readSettings();
        mints.remember();
        game.save('options', s);
        const now = await mints.readNow();
        ui.message('Reading the mine levels…');
        const mines = await game.readMines(now.senders.map((v) => v.id)), world = game.knownWorld() || { speed: 1, baseProd: 30 };
        ui.message('Reading the routes that already exist…');
        const existing = await readRoutes('reading the routes that already exist');

        const senders = now.senders.map((v) => {
            const at = s.assume ? maxLevelStats(v) : { mer: v.merchants, cap: v.capacity };
            return { id: v.id, name: v.name, x: v.x, y: v.y, mint: v.mint, mer: at.mer, cap: at.cap, stock: v.stock,
                prodBy: game.production(v, mines, world, s.bonus) };
        });
        const made = planNetwork(senders, now.mints, {
            packsPct: s.packs, mpf: s.speed, maxRoutes: MAX_ROUTES, chunks: s.parts, ratio: s.split === 'coin' ? COIN_RATIO : [1, 1, 1],
            headroom: HEADROOM, minSave: MIN_SAVING, detour: MAX_DETOUR,
            pullEveryMin: s.pull, awakeFrac: (24 - s.sleep) / 24, directOnly: s.direct,
        });
        if (!made.routes.length) throw new Error('No routes could be planned: the villages have too few merchants.');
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
        plan.differ = 0;
        for (const r of plan.routes) {
            const there = have.get(routeKey(r));
            if (!there) { r.state = ''; continue; }
            const other = there.amounts !== [r.wood, r.clay, r.iron].join('/');
            if (other) plan.differ++;
            if (r.state !== 'created') r.state = other ? 'exists, other amounts' : 'exists';
        }
        queue = plan.routes.filter((r) => !r.state);
        const others = existing.filter((x) => !planned.has(x.key)).length;
        ui.log((first ? '' : 'Checked: ') + existing.length + ' routes exist, ' + (plan.routes.length - queue.length) + ' of them from this plan' +
            (plan.differ ? ' (' + plan.differ + ' with other amounts, left as they are)' : '') + '. ' + queue.length + ' to create.');
        if (others) ui.log(others + (others === 1 ? ' existing route is' : ' existing routes are') + ' not part of this plan and will keep running.',
            true);
        const total = existing.length + queue.length, over = total - MAX_ROUTES;
        tooMany = !queue.length || over <= 0 ? ''
            : 'Creating ' + queue.length + ' more would make ' + total + ' routes, and the game allows ' + MAX_ROUTES + '. Delete at least ' + over +
                ' in the Account Manager first' +
                (others ? ' (' + others + (others === 1 ? ' is' : ' are') + ' not part of this plan)' : '') + ', then plan again.';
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
            if (!checkedOnce || sent.length >= CHECK_EVERY || !queue.length) confirmSent(await readRoutes('checking the route ' + routeName(r)));
        }, true);
    }
    // Every route that was sent must be in the route list. If one is not, the game did not create it: stop.
    function confirmSent(existing) {
        const have = new Set(existing.map((x) => x.key)), missing = sent.filter((r) => !have.has(routeKey(r)));
        for (const r of sent) r.state = have.has(routeKey(r)) ? 'created' : 'missing';
        const found = sent.length - missing.length;
        sent = [];
        if (missing.length) throw game.halt('The route ' + routeName(missing[0]) +
            (missing.length > 1 ? ' and ' + (missing.length - 1) + ' more were sent, but are' : ' was sent, but is') + ' not in the route list.');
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
    const NO_ROUTE = { near: 'Close to the mint: empty it by hand', few: 'Too few merchants for a route' };
    const TYPE = { stop: 'Stop', direct: 'Direct', feeder: 'To a stop' };
    let byId = new Map();
    const pathOf = (n) => {
        const path = [n];
        for (let c = n; c.route && path.length < 20;) { c = byId.get(c.route.to.id); path.push(c); }
        return path;
    };
    const feeding = (n) => {
        const all = [], open = n.from.slice();
        while (open.length) { const f = open.pop(); all.push(f); open.push(...f.from); }
        return all;
    };
    const describe = (n) => {
        const r = n.route, lines = ['<b>' + esc(n.name) + '</b> (' + coordOf(n) + '), ' + ROLES[n.role].label.toLowerCase() +
            (n.dm == null ? '' : ', ' + n.dm.toFixed(1) + ' fields from its mint')];
        if (r) lines.push('Each delivery: ' + fmt(r.wood) + ' wood, ' + fmt(r.clay) + ' clay, ' + fmt(r.iron) + ' iron with ' + r.k +
            ' merchants over ' + r.hop.toFixed(1) + ' fields. Path: ' + pathOf(n).map((p) => esc(p.name)).join(' &rarr; '));
        if (n.role === 'manual') lines.push(NO_ROUTE[n.few ? 'few' : 'near'] + '.');
        if (n.from.length) lines.push('Receives from ' + n.from.length + (n.from.length === 1 ? ' village' : ' villages') +
            (n.role === 'mint' ? '' : ': ' + n.from.map((f) => esc(f.name)).join(', ')));
        return lines.join('<br>');
    };
    const map = ui.villageMap({
        roles: ROLES, describe,
        related: (n) => {
            const path = pathOf(n), before = feeding(n);
            return { nodes: new Set(path.concat(before).map((x) => x.id)), edges: new Set(path.slice(0, -1).concat(before).map((x) => x.edge)) };
        },
    });
    function renderPlan() {
        const st = plan.stats;
        $('noplan').hidden = true; $('plan').hidden = false;
        $('stats').innerHTML = ui.stats([[st.routes + ' of ' + MAX_ROUTES, 'Routes used'], [st.direct, 'Send straight to the mint'],
            [st.feeders, 'Send to a stop'], [st.stops, 'Stops'], [st.manual, 'Without a route'],
            [st.estimate.toFixed(0) + '%', (plan.settings.split === 'coin' ? 'Of what fits the coin ratio' : 'Of what can go in equal amounts') +
            ' reaches the mint (estimate)']]);
        ui.table('routes', [['#', 1], ['Status'], ['From'], ['To'], ['Type'], ['Wood / clay / iron', 1], ['Merchants', 1], ['Fields', 1]],
            plan.routes.map((r, n) => [n + 1, '', place(r.from), place(r.to), TYPE[r.role], [r.wood, r.clay, r.iron].map(fmt).join(' / '), r.k,
                r.hop.toFixed(1)]));
        // villages
        const none = plan.manual.concat(plan.unroutable),
            receivers = [...new Set(plan.mints.map(coordOf).concat(plan.routes.filter((r) => !r.toMint).map((r) => coordOf(r.to))))];
        const coords = { send: plan.routes.map((r) => coordOf(r.from)), recv: receivers, none: none.map(coordOf) };
        for (const [key, title] of LISTS) {
            $(key + '_h').textContent = title + ' (' + coords[key].length + ')';
            $(key).value = coords[key].join(' ');
        }
        ui.table('manual', [['Village'], ['Mint'], ['Fields to the mint', 1], ['Merchants', 1], ['Why']], none.map((v) => {
            const mint = plan.mints[v.mint], few = plan.unroutable.includes(v);
            return [place(v), mint.name, Math.hypot(v.x - mint.x, v.y - mint.y).toFixed(1), v.mer, NO_ROUTE[few ? 'few' : 'near']];
        }));
        // map
        const node = (v, role, more) => Object.assign({ id: v.id, name: v.name, x: v.x, y: v.y, role, from: [] }, more);
        const nodes = plan.mints.map((m) => node(m, 'mint')).concat(plan.routes.map((r) => node(r.from, r.role, { route: r, dm: r.from.dm })),
            none.map((v) => node(v, 'manual',
            { few: plan.unroutable.includes(v), dm: Math.hypot(v.x - plan.mints[v.mint].x, v.y - plan.mints[v.mint].y) })));
        byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
            if (!n.route) continue;
            const relay = n.role !== 'direct';
            byId.get(n.route.to.id).from.push(n);
            n.edge = { from: n.id, to: n.route.to.id, color: ROLES[n.role].color, width: n.role === 'stop' ? 2.6 : relay ? 1.8 : 1,
                alpha: relay ? 0.85 : 0.3, arrow: relay };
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
            ui.markRow('routes', tr, look[x.state] || (x.state ? 'old' : isNext ? (stopped ? 'bad' : 'next') : ''),
                x.state || (isNext ? (stopped ? 'stopped' : 'next') : ''));
        });
        const next = $('next');
        next.className = 'hg-next' + (tooMany && !stopped ? ' hg-bad' : '');
        if (stopped) next.textContent = '';
        else if (tooMany) next.textContent = tooMany;
        else if (!r) next.innerHTML = '<b>All routes of this plan exist.</b><br>' +
            (plan.differ ? plan.differ + (plan.differ === 1 ? ' has' : ' have') + ' other amounts than planned. To change that, delete ' +
            (plan.differ === 1 ? 'it' : 'them') + ' in the Account Manager and plan again.' : 'You can check them in the Account Manager.');
        else next.innerHTML = '<b>' + esc(place(r.from)) + ' &rarr; ' + esc(place(r.to)) + '</b><br>' + fmt(r.wood) + ' wood, ' + fmt(r.clay) +
            ' clay, ' + fmt(r.iron) + ' iron each time';
    }

    // ==================================================================== start
    for (const id of numberIds) if (saved[id] != null) $(id).value = saved[id];
    if (saved.split === 'equal') radio('equal').checked = true;
    if (saved.direct) $('direct').checked = true;
    if (saved.assume) $('assume').checked = true;
    if (!$('speed').value && game.knownWorld()) $('speed').value = game.knownWorld().minutesPerField;
    ui.onPress($('calc'), () => game.action(makePlan), true);
    ui.onPress($('check'), checkList, true);
    ui.onPress($('go'), createNext);
    LISTS.forEach(([key]) => ui.copyButton($(key + '_copy'), $(key)));
    ui.showTab('settings');
    refresh();
    if (!canUse) ui.stop('Delivery Planner needs ' + (hasPremium ? 'the Account Manager' : 'a Premium Account'),
        hasPremium ? 'It creates the Account Manager\'s trading routes, and the Account Manager is not active on this account.'
        : 'It reads the Premium overviews, and Premium is not active on this account.');
    const readFirst = () => { if (canUse) mints.readFirst(); };
    readFirst();
    game.showStop();
    window.__higamyDeliveryPlanner = { show() { game.setClosed(false); ui.show(); readFirst(); game.showStop(); } };
})();
