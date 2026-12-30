/*
 * Script Name: Mint Pull
 * Version: 1.0.0
 * Last Updated: 2026-12-30
 * Author: higamy
 * Author Contact: higamy (Discord)
 * Needs: Premium Account
 *
 * Pulls resources from your villages for minting coins, in two situations:
 *   Minting now: pulls resources from every village to your mint villages, straight or also through intermediate villages.
 *   Pre-mint:    moves resources from far away into the villages nearest your mints, up to a warehouse limit you set.
 * Every send is in coin ratio.
 *
 * Running the script reads your villages and groups. After that, one press of the send button is one "request resources"
 * at the market. Nothing is sent by itself. The Help tab in the script explains how to use it.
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
    if (window.__higamyMintPull) { window.__higamyMintPull.show(); return; }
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
    // @include mintPull.core.js
    // @include mintPull.map.js

    // ==================================================================== the window
    const HELP = [
        ['What it does',
            '<p>Minting coins is limited by how fast your merchants bring resources to the village where you mint. Mint Pull works out which villages should send what, and sends it with one press per receiving village.</p>' +
            '<ul><li><b>Minting now</b>: every village sends straight to its mint village. If you allow it, villages that cannot keep up also send to a village on the way.</li>' +
            '<li><b>Pre-mint</b>: before you start, it moves resources from the villages far from your mint into the villages closest to it, and into the mint village itself. Once you start minting, those resources have only a short way to go, and the far villages have room again.</li></ul>' +
            '<p>Every send is in coin ratio (' + COIN_COST.map((a) => a / 1000).join(' : ') + '). So a village that has run out of one resource sends nothing, and what it has too much of stays there.</p>'],
        ['How to use it',
            '<ol><li>Run the script. It reads your villages and groups first, which takes a moment.</li>' +
            '<li>In <b>Settings</b>, choose each mint village and the group of villages that send to it. If you have no groups, choose All villages.</li>' +
            '<li>Choose <b>Minting now</b>, or <b>Pre-mint</b> and how full the warehouses may get.</li>' +
            '<li>Press <b>Plan the pulls</b>. Look at the plan and the map. Point at a village on the map to see what it sends, or why it sends nothing. The Villages tab lists the reasons too.</li>' +
            '<li>Press <b>Send next request</b> once for each line in the list. While that button is selected, Enter does the same.</li>' +
            '<li>When everything is sent, the button says <b>Recalculate sends</b>. Press it when your merchants are back to plan the next wave. The script tells you when that is.</li></ol>'],
        ['The settings',
            '<ul><li><b>Flag booster ends</b> (minting now): nothing is sent that would arrive after this time. Leave it empty if you have no end time.</li>' +
            '<li><b>Allow sending to intermediate villages</b> (minting now): villages with more than their own merchants can bring to the mint also send to a village on the way that has merchants to spare. It sends the resources on the next time you run the script. This can bring in more coins, but it takes more requests.</li>' +
            '<li><b>I run the script every</b>: merchants that are back wait until you run the script again, so this decides who cannot keep up and who can help. Enter what you will really do. If you run it much less often, resources wait in the intermediate villages and you get fewer coins than by sending straight. If you run it only every couple of hours, sending straight is usually as good, and the plan may use no intermediate villages at all.</li>' +
            '<li><b>Fill warehouses up to</b>: in a pre-mint, no village is filled above this, mint villages included. While minting, it is the limit for intermediate villages. It counts what a village holds, everything on its way there, and what its mines make until then. It does not count on the village sending anything away, so nothing overflows if you run the script late. Leave room for resource packs you add.</li>' +
            '<li><b>The mint starts in</b> (pre-mint): used to keep room for what the mines add until then.</li>' +
            '<li><b>Fine tuning</b>: what sending villages keep, how much nearer a pre-mint send must bring the resources, your mine production bonus, and merchant speed (filled in from the world settings).</li></ul>'],
        ['Good to know',
            '<ul><li>While you are minting, the plan counts on your mint villages turning resources into coins as they arrive. There is no fill limit for them.</li>' +
            '<li>Turn the automatic minting off while you pre-mint, because the mint villages are filled too. Otherwise the coins are made before your flag booster starts.</li>' +
            '<li>The script only uses merchants that are at home when you plan. Send soon after planning.</li>' +
            '<li>Run it on the map screen to see the plan drawn on the game map as well. Minimise or move this window to see it.</li>' +
            '<li>Your settings are remembered in this browser.</li></ul>'],
        ['If it stops',
            '<p>If a request fails, the script stops and says why. The button then says <b>Recalculate sends</b>. Press it to read your villages again and make a new plan, which counts what was already sent. If it stops again, refresh the page and run the script again.</p>'],
        ['What you need', '<p>A Premium Account, because the script reads the Premium overviews and uses the market\'s request function. It works with the desktop version of the game.</p>'],
    ];
    const ui = higamyUI({ id: 'hgmp', name: 'Mint Pull', version: '1.0.0', needs: 'Needs a Premium Account', help: HELP,
        onClose: () => { game.setClosed(true); hideOnGameMap(); } });
    const game = higamyGame(ui, 'mintpull', () => 'Press "' + againLabel() + '" to go on. If it stops again, refresh the page.');
    const { $, esc, fmt } = ui;
    const millions = (n) => (n / 1e6).toFixed(1) + 'M';
    const coordOf = (v) => v.x + '|' + v.y;

    const TARGET_HELP = {
        pre: 'No village is filled above this, mint villages included.',
        relay: 'No intermediate village is filled above this, even if you run the script later than planned.',
    };

    ui.build([
        { key: 'main', label: 'Plan and send', html:
            ui.empty('noplan', 'There is no plan yet. Check your settings, then press <b>Plan the pulls</b>.') +
            '<div class="hg-pane"' + ui.idAttr('plan') + ' hidden><div class="hg-stats"' + ui.idAttr('stats') + '></div>' +
            ui.goPanel('Send next request') +
            ui.section('Requests, one for each receiving village', '<div class="hg-scroll"' + ui.idAttr('requests') + '></div>') + '</div>' },
        { key: 'map', label: 'Map', html: '<div class="hg-line">' + ui.button('drawmap', 'Draw on the game map') +
            ui.button('clearmap', 'Clear the game map') + '<span' + ui.idAttr('maphint') + '></span></div>' + ui.mapHtml },
        { key: 'villages', label: 'Villages', html:
            ui.section('How full your villages are, by distance from the mint', '<div class="hg-scroll"' + ui.idAttr('rings') + '></div>') +
            ui.section('Villages that send nothing, and why', '<div class="hg-scroll"' + ui.idAttr('idle') + '></div>') +
            ui.section('Every send in this plan', '<div class="hg-scroll"' + ui.idAttr('sends') + '></div>') },
        { key: 'settings', label: 'Settings', html:
            ui.section('Your mints', game.mintsHtml) +
            ui.section('What do you want to do?',
                ui.field({ id: 'mode', type: 'radio', label: 'I am', value: 'now',
                    options: [['now', '<b>Minting now</b>: pull to my mints'],
                    ['pre', '<b>Pre-mint</b>: fill the villages nearest my mints']] }) +
                ui.field({ id: 'end', type: 'datetime-local', label: 'Flag booster ends', cls: 'hg-for-now',
                    help: 'Server time. Nothing is sent that would arrive later. Leave empty if there is no end.' }) +
                ui.field({ id: 'relay', type: 'checkbox', label: 'Allow sending to intermediate villages', cls: 'hg-for-now',
                    help: 'If this is off, every village sends straight to its mint village.' }) +
                ui.field({ id: 'every', type: 'number', label: 'I run the script every', value: 30, min: 1, max: 1440, unit: 'minutes', cls: 'hg-for-relay',
                    help: 'Decides which villages need help and which can give it.' }) +
                ui.field({ id: 'target', type: 'number', label: 'Fill warehouses up to', value: 80, min: 5, max: 100, unit: '%', cls: 'hg-for-pre hg-for-relay',
                    help: TARGET_HELP.pre }) +
                ui.field({ id: 'hours', type: 'number', label: 'The mint starts in', value: 8, min: 0, max: 72, step: 0.5, unit: 'hours', cls: 'hg-for-pre',
                    help: 'Room is kept for what the mines add until then.' })) +
            ui.more('Fine tuning',
                ui.field({ id: 'keep', type: 'number', label: 'Sending villages keep', value: 0, min: 0, max: 95, unit: '% of their warehouse' }) +
                ui.field({ id: 'nearer', type: 'number', label: 'A send must bring resources nearer by', value: 4, min: 0.5, step: 0.5,
                    unit: 'fields', cls: 'hg-for-pre' }) +
                ui.field({ id: 'bonus', type: 'number', label: 'Mine production bonus', value: 20, min: 0, max: 300, unit: '%', cls: 'hg-for-pre hg-for-relay',
                    help: 'Premium bonus, flags and similar, on top of the mine level.' }) +
                ui.field({ id: 'speed', type: 'number', label: 'Merchants need', min: 0.01, step: 0.01, unit: 'minutes per field',
                    help: 'Filled in from the world settings.' })) +
            '<div class="hg-line">' + ui.button('calc', 'Plan the pulls', true) + '<span' + ui.idAttr('msg') + ' role="status"></span></div>' },
    ]);

    // ==================================================================== state
    let plan = null, requests = [], next = 0;
    let stale = false;              // something failed since the plan was made: make a new one before sending any more
    let sending = false, recalculating = false, letGo = () => {};
    const saved = game.load('options') || {};
    const settingIds = ['every', 'target', 'hours', 'end', 'keep', 'nearer', 'bonus', 'speed'];
    const radio = (value) => ui.root.querySelector('input[name="hgmp_mode"][value="' + value + '"]');
    const mode = () => (radio('pre').checked ? 'pre' : 'now');
    const canUse = game.hasFeature('Premium');
    const mints = game.mintSettings((world) => {
        if (!$('speed').value) $('speed').value = world.minutesPerField;
        const seen = game.seenBonus(world, mints.villages());
        if (saved.bonus == null && seen != null) $('bonus').value = seen;
    });

    // After a stop, both buttons start again: they read the villages (if that is what failed) or make a new plan.
    const againLabel = () => (mints.ready() ? 'Recalculate sends' : 'Try again');
    // Nothing (more) to send in this plan: the next press of the send button makes a new one
    const allSent = () => !!plan && next >= requests.length;
    // Every button that can lead to a request is switched on and off here, and nowhere else.
    function refresh() {
        const stopped = game.stopped(), again = recalculating ? 'Recalculating\u2026' : stopped || stale ? againLabel() : '';
        $('calc').textContent = again || 'Plan the pulls';
        const goAgain = again || (allSent() ? againLabel() : '');
        $('go').textContent = goAgain || 'Send next request';
        ui.waiting($('go'), sending || recalculating);
        $('calc').disabled = !canUse || !(stopped || mints.ready());
        $('go').disabled = !canUse || !plan || !(goAgain || game.canRequestResources());
        $('drawmap').disabled = !plan || !gameMap.here();
        $('clearmap').disabled = !gameMap.hooked;
    }
    function showMode() {
        const shown = mode() === 'pre' ? ['pre'] : $('relay').checked ? ['now', 'relay'] : ['now'];
        ui.root.querySelectorAll('.hg-for-pre, .hg-for-now, .hg-for-relay').forEach((el) => {
            el.hidden = !shown.some((name) => el.classList.contains('hg-for-' + name));
        });
        $('target').closest('.hg-row').querySelector('.hg-help').textContent = TARGET_HELP[mode() === 'pre' ? 'pre' : 'relay'];
    }
    game.onChange(() => {
        if (game.stopped()) { stale = !!plan; letGo(); }        // a key that is still held down must not press the button again
        refresh();
        renderSending();
    });

    // The game's clock (server time, as every game page shows it), else this computer's
    function serverNow() {
        const t = document.querySelector('#serverTime'), d = document.querySelector('#serverDate');
        const tm = t && /(\d{1,2}):(\d{2}):(\d{2})/.exec(t.textContent), dm = d && /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d.textContent);
        return tm && dm ? new Date(+dm[3], +dm[2] - 1, +dm[1], +tm[1], +tm[2], +tm[3]) : new Date();
    }
    const clockIn = (minutes) => {
        const d = new Date(serverNow().getTime() + minutes * 60000);
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    };

    // ==================================================================== resources already on their way
    // The transports overview (incoming). A row is read by its resource icons and the coordinates of its destination.
    // The script also remembers what it sent itself, and the higher of the two counts, so a row that cannot be read
    // never leads to a village being overfilled.
    function amountIn(row, type) {
        const icon = row.querySelector('.' + type);
        if (!icon) return 0;
        const box = icon.parentElement;
        if (box.querySelectorAll('.wood, .stone, .iron').length <= 1) return game.toInt(box.textContent);
        let text = '';                                  // several resources in one cell: read up to the next icon
        for (let n = icon.nextSibling; n && !(n.nodeType === 1 && n.matches('.wood, .stone, .iron')); n = n.nextSibling) text += n.textContent;
        return game.toInt(text);
    }
    async function readIncoming() {
        const doing = 'reading the transports on their way', seen = new Map(), onWay = new Map();
        const take = (doc) => {
            for (const row of doc.querySelectorAll('.row_a, .row_b')) {
                const cell = row.children[4], m = (cell && /(\d{1,3})\|(\d{1,3})/.exec(cell.textContent)) ||
                    [...row.textContent.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
                if (m) seen.set(row.textContent.replace(/\s+/g, ' ').trim(),
                    { to: m[1] + '|' + m[2], res: ['wood', 'stone', 'iron'].map((t) => amountIn(row, t)) });
            }
        };
        const url = 'trader&type=inc', first = await game.readOverview(url, '0', -1, '.row_a, .row_b', doing);
        take(first);
        for (const p of game.otherPages(first)) take(await game.readOverview(url, '0', p, '.row_a, .row_b', doing));
        for (const t of seen.values()) onWay.set(t.to, t.res.map((a, r) => a + (onWay.get(t.to) || [0, 0, 0])[r]));
        return onWay;
    }
    const ownSends = () => game.loadList('sent').filter((s) => s.arrive > Date.now() && Array.isArray(s.res) && s.res.length === 3);
    function ownOnWay() {
        const onWay = new Map();
        for (const s of ownSends()) onWay.set(s.to, s.res.map((a, r) => a + (onWay.get(s.to) || [0, 0, 0])[r]));
        return onWay;
    }

    // ==================================================================== step 1: plan
    function readSettings() {
        const s = { mode: mode(), end: $('end').value, relay: $('relay').checked };
        const fills = s.mode === 'pre' || s.relay;              // villages are filled up, so the limit and the mines count
        for (const id of settingIds) if (id !== 'end') s[id] = parseFloat($(id).value);
        const wrong = mints.problem() ||
            (!(s.speed > 0) ? 'Enter how many minutes merchants need per field (under Fine tuning).' : null) ||
            (!(s.keep >= 0 && s.keep < 100) ? 'What sending villages keep must be from 0 to under 100%.' : null) ||
            (s.mode === 'now' && s.relay && !(s.every >= 1 && s.every <= 1440)
                ? 'Enter how often you run the script, from 1 to 1,440 minutes.' : null) ||
            (fills && !(s.target > 0 && s.target <= 100) ? 'Warehouses can be filled up to 1 to 100%.' : null) ||
            (s.mode === 'pre' && !(s.hours >= 0) ? 'Enter in how many hours the mint starts (0 or more).' : null) ||
            ((fills && !(s.bonus >= 0)) || (s.mode === 'pre' && !(s.nearer > 0)) ? 'Check the numbers under Fine tuning.' : null);
        if (wrong) throw new Error(wrong);
        s.minutesLeft = s.mode === 'now' && s.end ? (new Date(s.end).getTime() - serverNow().getTime()) / 60000 : Infinity;
        if (!(s.minutesLeft > 0)) throw new Error('The end of the flag booster is in the past. Correct it, or leave it empty.');
        return s;
    }
    async function makePlan() {
        const s = readSettings();
        mints.remember();
        game.save('options', s);
        // Read everything fresh: stock and merchants change all the time
        const now = await mints.readNow(), mintList = now.mints;
        const onWay = ownOnWay();
        let mines = new Map(), world = game.knownWorld() || { speed: 1, baseProd: 30 };
        if (s.mode === 'pre' || s.relay) {                      // only filling villages up needs these
            ui.message('Reading the transports on their way…');
            (await readIncoming()).forEach((res, to) => onWay.set(to, res.map((a, r) => Math.max(a, (onWay.get(to) || [0, 0, 0])[r]))));
            if (s.mode === 'now' || s.hours > 0) mines = await game.readMines(now.senders.concat(mintList).map((v) => v.id));
        }
        await game.restoreGroup();

        const entry = (v, mint, isMint) => ({ id: v.id, name: v.name, x: v.x, y: v.y, mint, isMint, cap: v.capacity, stock: v.stock, home: v.home,
            merchants: v.merchants, incoming: onWay.get(coordOf(v)) || [0, 0, 0], prodBy: game.production(v, mines, world, s.bonus || 0) });
        const villages = now.senders.map((v) => entry(v, v.mint, false)).concat(mintList.map((m, k) => entry(m, k, true)));
        plan = s.mode === 'pre'
            ? planPreMint(villages, mintList, { target: s.target, hours: s.hours, keep: s.keep, minSave: s.nearer, mpf: s.speed })
            : planMintNow(villages, mintList, { minutesLeft: s.minutesLeft, keep: s.keep, mpf: s.speed, relay: s.relay, every: s.every,
                target: s.target });
        plan.mints = mintList; plan.settings = s;

        // One request per receiving village, asking all of its senders at once: the biggest first, and while minting the mints first
        const byTarget = new Map();
        for (const e of plan.sends) {
            if (!byTarget.has(e.to.id)) byTarget.set(e.to.id, { to: e.to, sends: [], total: 0, res: [0, 0, 0] });
            const r = byTarget.get(e.to.id);
            r.sends.push(e); r.total += e.total; r.res = [r.res[0] + e.wood, r.res[1] + e.clay, r.res[2] + e.iron];
        }
        requests = [...byTarget.values()].sort((a, b) => (s.mode === 'now' ? b.to.isMint - a.to.isMint : 0) || b.total - a.total);
        next = 0;
        stale = recalculating = false;
        $('log').textContent = '';
        renderPlan();
        ui.message('');
        ui.showTab('main');
        refresh();
        if (!$('go').disabled) $('go').focus();
    }

    // The player's press after a stop, or when everything is sent. Never called by the script itself.
    async function startAgain() {
        if (recalculating) return;
        letGo();                                                // so a held Enter does not go on to send the new plan
        if (game.stopped() && !game.resume()) return;           // the failed request is still being dealt with
        if (!mints.ready()) { await mints.readFirst(); return; }
        const old = plan;
        recalculating = true;
        refresh();
        await game.action(makePlan);
        recalculating = false;
        refresh();
        if (plan === old && !game.stopped()) ui.showTab('settings');    // a setting is wrong: the message about it is there
    }
    const planPressed = () => (game.stopped() || stale ? startAgain() : game.action(makePlan));

    // ==================================================================== step 2: send
    // One press = one request. Nothing here repeats by itself, and any failure stops everything.
    async function sendNext() {
        if ($('go').disabled) return;
        if (game.stopped() || stale || allSent()) { await startAgain(); return; }
        await game.action(async () => {
            const r = requests[next], data = {};
            for (const e of r.sends) {
                data['resource[' + e.from.id + '][wood]'] = e.wood;
                data['resource[' + e.from.id + '][stone]'] = e.clay;
                data['resource[' + e.from.id + '][iron]'] = e.iron;
            }
            sending = true;
            refresh();
            try { await game.requestResources(r.to.id, data, 'requesting resources for ' + r.to.name); } finally { sending = false; }
            next++;
            if (allSent()) letGo();                              // a held Enter ends here: it does not go on to make a new plan
            const now = Date.now();
            game.save('sent', ownSends().concat(r.sends.map((e) => ({ to: coordOf(r.to), res: [e.wood, e.clay, e.iron],
                arrive: now + (e.arriveMin + 1) * 60000 }))));
            ui.log(r.to.name + ': ' + fmt(r.total) + ' requested from ' + villagesText(r.sends.length));
            if (gameMap.hooked) drawOnGameMap();                 // its arrows turn green
        }, true);
    }
    const villagesText = (n) => n + (n === 1 ? ' village' : ' villages');

    // ==================================================================== showing the plan
    const ROLES = {
        idle: { label: 'Sends nothing', color: '#7b6a5c', shape: 'ring', size: 4.5 },
        sender: { label: 'Sends', color: '#eb6834', shape: 'dot', size: 5 },
        both: { label: 'Sends and receives', color: '#2a78d6', shape: 'dot', size: 6 },
        receiver: { label: 'Receives', color: '#1baf7a', shape: 'diamond', size: 8 },
        mint: { label: 'Mint village', color: '#f0c800', shape: 'star', size: 14 },
    };
    const amounts = (a) => ['wood', 'clay', 'iron'].map((name, r) => (a[r] > 0 ? fmt(a[r]) + ' ' + name : '')).filter(Boolean).join(', ');
    const describe = (n) => {
        const v = n.v, after = RES.map((r) => v.stock[r] - v.sent[r] + v.got[r]), pct = (a) => Math.round((100 * Math.max(...a)) / v.cap) + '%';
        const lines = ['<b>' + esc(n.name) + '</b> (' + coordOf(n) + '), ' + (v.isMint ? 'mint village' : v.dm.toFixed(1) + ' fields from the mint')];
        for (const e of n.out) lines.push('<b>Sends</b> ' + amounts([e.wood, e.clay, e.iron]) + ' to ' + esc(e.to.name) + ' (' + e.hop.toFixed(1) +
            ' fields, ' + e.arriveMin + ' min, ' + e.merchants + (e.merchants === 1 ? ' merchant)' : ' merchants)'));
        if (v.why) lines.push('<b>Sends nothing:</b> ' + esc(v.why));
        if (n.inn.length) lines.push('<b>Receives</b> ' + amounts(v.got) + ' from ' + villagesText(n.inn.length));
        const changes = (n.out.length || n.inn.length) && !(v.isMint && plan.settings.mode === 'now');      // a mint makes coins of it
        lines.push('Holds ' + v.stock.map(fmt).join(' / ') + ' (' + pct(v.stock) + ' full)' +
            (changes ? ', after this plan ' + after.map(fmt).join(' / ') + ' (' + pct(after) + ')' : '') + '.' +
            (v.isMint ? '' : ' Merchants at home: ' + v.home + ' of ' + v.merchants + '.'));
        return lines.join('<br>');
    };
    const map = ui.villageMap({
        roles: ROLES, describe,
        related: (n) => ({ nodes: new Set([n.id, ...n.out.map((e) => e.to.id), ...n.inn.map((e) => e.from.id)]), edges: new Set(n.edges) }),
    });
    function renderPlan() {
        const st = plan.stats, s = plan.settings, V = plan.villages, back = plan.sends.map((e) => e.backMin).sort((a, b) => a - b);
        $('noplan').hidden = true; $('plan').hidden = false;
        const cards = [[millions(st.moved), 'Resources in this wave'], [requests.length, 'Requests'], [st.senders, 'Villages sending'],
            [fmt(st.merchants), 'Merchants used']];
        if (s.mode === 'pre') cards.push([st.meanBefore.toFixed(1) + ' &rarr; ' + st.meanAfter.toFixed(1),
            'Average distance to the mint, in fields']);
        if (s.mode === 'now' && s.relay) cards.push([st.relays, 'Intermediate villages used'], [millions(st.relayed), 'Sent to them']);
        if (s.minutesLeft < Infinity) cards.push([Math.floor(s.minutesLeft / 60) + 'h ' + Math.floor(s.minutesLeft % 60) + 'm',
            'Until the flag booster ends']);
        if (back.length) cards.push([clockIn(back[back.length >> 1]), 'Half the merchants are back'],
            [clockIn(back[back.length - 1]), 'All merchants are back']);
        if (st.tooLate > 0) cards.push([millions(st.tooLate), 'Too far to arrive in time']);
        $('stats').innerHTML = ui.stats(cards);
        const place = (v) => v.name + ' (' + coordOf(v) + ')',
            full = (v) => Math.round((100 * Math.max(...RES.map((r) => v.stock[r] + v.incoming[r] + v.got[r] - v.sent[r]))) / v.cap) + '%';
        ui.table('requests', [['#', 1], ['Status'], ['Receives'], ['From'], ['Wood', 1], ['Clay', 1], ['Iron', 1],
            ['Longest trip', 1]].concat(s.mode === 'pre' || s.relay ? [['Full on arrival', 1]] : []),
            requests.map((r, n) => [n + 1, '', place(r.to), villagesText(r.sends.length), fmt(r.res[0]), fmt(r.res[1]), fmt(r.res[2]),
                Math.max(...r.sends.map((e) => e.arriveMin)) + ' min', s.mode === 'now' && r.to.isMint ? '-' : full(r.to)]
                .slice(0, s.mode === 'pre' || s.relay ? 9 : 8)));
        ui.table('sends', [['From'], ['To'], ['Wood / clay / iron', 1], ['Merchants', 1], ['Fields', 1], ['Arrives in', 1]],
            plan.sends.slice().sort((a, b) => b.from.dm - a.from.dm).map((e) => [place(e.from), place(e.to),
                [e.wood, e.clay, e.iron].map(fmt).join(' / '), e.merchants, e.hop.toFixed(1), e.arriveMin + ' min']));
        const idle = V.filter((v) => v.why).sort((a, b) => a.dm - b.dm);
        ui.table('idle', [['Village'], ['Fields to the mint', 1], ['Merchants at home', 1], ['Why', 'wrap']],
            idle.map((v) => [place(v), v.dm.toFixed(1), v.home + ' of ' + v.merchants, v.why.charAt(0).toUpperCase() + v.why.slice(1)]));
        // how full the villages are, ring by ring
        const RINGS = [0, 3, 6, 9, 12, 15, 18, Infinity];
        const ring = (label, L) => {
            const cap = L.reduce((a, v) => a + 3 * v.cap, 0) || 1, now = L.reduce((a, v) => a + total3(v.stock), 0),
                change = L.reduce((a, v) => a + total3(v.got) - total3(v.sent), 0);
            return [label, L.length, Math.round((100 * now) / cap) + '%',
                s.mode === 'now' && L.length && L[0].isMint ? '-' : Math.round((100 * (now + change)) / cap) + '%'];
        };
        const bands = RINGS.slice(0, -1).map((from, i) => {
            const to = RINGS[i + 1], label = to === Infinity ? 'over ' + from + ' fields' : from + ' to ' + to + ' fields';
            return ring(label, V.filter((v) => !v.isMint && v.dm >= from && v.dm < to));
        });
        ui.table('rings', [['Distance from the mint'], ['Villages', 1], ['Full now', 1], ['After this wave', 1]],
            [ring('Mint villages', V.filter((v) => v.isMint))].concat(bands).filter((r) => r[1] > 0));
        // map
        const nodes = V.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, role: v.isMint ? 'mint' : v.role || 'idle', v, out: [], inn: [],
            edges: [] })), byId = new Map(nodes.map((n) => [n.id, n]));
        const biggest = Math.max(1, ...plan.sends.map((e) => e.total));
        map.set(nodes, plan.sends.map((e) => {
            const f = byId.get(e.from.id), t = byId.get(e.to.id),
                edge = { from: f.id, to: t.id, color: ROLES.sender.color, width: 0.8 + (2 * e.total) / biggest, alpha: 0.45, arrow: true };
            f.out.push(e); t.inn.push(e); f.edges.push(edge); t.edges.push(edge);
            return edge;
        }));
        if (gameMap.here()) drawOnGameMap(); else $('maphint').textContent = 'Run the script on the map screen to draw the plan there too.';
        renderSending();
    }
    function renderSending() {
        if (!plan) return;
        const n = requests.length, r = requests[next], stopped = game.stopped() || stale;
        ui.progress(next, n);
        $('status').textContent = next + ' of ' + n + ' sent.';
        ui.rowsOf('requests').forEach((tr, i) => ui.markRow('requests', tr, i < next ? 'done' : i === next ? (stopped ? 'bad' : 'next') : '',
            i < next ? 'sent' : i === next ? (stopped ? 'stopped' : 'next') : ''));
        const back = plan.sends.map((e) => e.backMin).sort((a, b) => a - b);
        let text;
        if (stopped) text = 'This plan was stopped. A new one counts what was already sent.';
        else if (!n && plan.settings.mode === 'pre') text = 'Nothing to move right now: the villages near your mints are full, the far ones are empty, or the merchants are out.';
        else if (!n) text = 'Nothing to pull right now: your merchants are out, or nothing would arrive in time.';
        else if (!r) {
            const s = plan.settings;
            text = '<b>This wave is sent.</b><br>Plan the next one ' + (s.mode === 'now' && s.relay
                ? 'in ' + s.every + ' minutes, as you entered. Merchants are back: half at '
                : 'when merchants are back: half at ') +
                clockIn(back[back.length >> 1]) + ', all by ' + clockIn(back[back.length - 1]) + '.';
        } else if (!game.canRequestResources()) {
            text = 'The game\'s function for requesting resources is not on this page. Run the script on another game page to send.';
        } else {
            text = '<b>' + esc(r.to.name) + ' (' + coordOf(r.to) + ')</b> from ' + villagesText(r.sends.length) + '<br>' + fmt(r.res[0]) + ' wood, ' +
                fmt(r.res[1]) + ' clay, ' + fmt(r.res[2]) + ' iron';
        }
        $('next').innerHTML = text;
        refresh();
    }
    // On the game map: orange is planned, gold goes into a mint, green is sent
    function drawOnGameMap() {
        const sent = new Set(requests.slice(0, next).map((r) => r.to.id)), biggest = Math.max(1, ...plan.sends.map((e) => e.total));
        const color = (to, plain) => (sent.has(to.id) ? '#7cfc00' : to.isMint ? '#ffd700' : plain);
        gameMap.show(plan.sends.map((e) => ({ x1: e.from.x, y1: e.from.y, x2: e.to.x, y2: e.to.y, width: 1 + (3 * e.total) / biggest,
            color: color(e.to, '#ff8c1a') })),
            requests.map((r) => ({ x: r.to.x, y: r.to.y, text: '+' + Math.round(r.total / 1000) + 'k', color: color(r.to, '#3fe08f') })));
        $('maphint').textContent = 'Drawn on the game map. Orange: planned. Gold: into a mint. Green: sent.';
    }

    // Closing the window takes the plan off the game map; showing it again puts it back
    let wasDrawn = false;
    function hideOnGameMap() { wasDrawn = gameMap.lines.length > 0; gameMap.clear(); }

    // ==================================================================== start
    for (const id of settingIds) if (saved[id] != null) $(id).value = saved[id];
    if (saved.mode === 'pre') radio('pre').checked = true;
    $('relay').checked = saved.relay === true;
    if (!$('speed').value && game.knownWorld()) $('speed').value = game.knownWorld().minutesPerField;
    [radio('pre'), radio('now'), $('relay')].forEach((r) => r.addEventListener('change', showMode));
    ui.onPress($('calc'), planPressed, true);
    letGo = ui.onPress($('go'), sendNext);
    $('drawmap').addEventListener('click', () => { drawOnGameMap(); refresh(); });
    $('clearmap').addEventListener('click', () => { gameMap.clear(); $('maphint').textContent = 'Cleared.'; });
    showMode();
    ui.showTab('settings');
    refresh();
    if (!canUse) ui.stop('Mint Pull needs a Premium Account',
        'It reads the Premium overviews and uses the market\'s request function, and Premium is not active on this account.');
    const readFirst = () => { if (canUse) mints.readFirst(); };
    readFirst();
    game.showStop();
    window.__higamyMintPull = { show() { game.setClosed(false); ui.show(); if (wasDrawn && plan) drawOnGameMap(); readFirst(); game.showStop(); } };
})();
