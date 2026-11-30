/*
 * Create ONE delivery route (Account Manager > Market > trading routes) as a test.
 *
 * How to use: run on any in-game page while logged in. A small panel shows the route.
 * Click "Create this route" (or press Enter) to send one request, then the script reads
 * the Market Manager page once and tells you whether the route is really there.
 * There is always at least 200 ms between requests.
 *
 * The route below is a real one from the plan, so the full script will skip it afterwards.
 * Plan generated: 2026-11-30, 250 routes, north mint 439|377, south mint 446|412
 */
(function () {
    'use strict';

    // ------------------------------------------------------------------ the route to create
    // [startVillageId, startX, startY, targetX, targetY, wood, clay, iron, startName, targetName]
    const ROUTE = [18626, 439, 378, 439, 377, 26000, 26000, 26000, "091 Noble", "* NORTH MINT 041 Noble"];

    const REQUEST_GAP_MS = 300;     // pause between requests; anything below 200 is raised to 200
    const MIN_GAP_MS = 200;
    const ROUTE_TIME = '0.001';     // "time" field of a recurring route; 0.001 fires about every 2 minutes
    const RECURRING = true;
    const ARRIVAL_TIME = true;      // same as the routes created by hand

    if (typeof game_data === 'undefined' || !game_data.csrf) {
        alert('Run this on a Tribal Wars game page while logged in.');
        return;
    }
    if (document.getElementById('dlv_test_panel')) return;

    const GAP_MS = Math.max(MIN_GAP_MS, REQUEST_GAP_MS);
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const fmt = (n) => Number(n).toLocaleString('en-GB');
    const [startId, sx, sy, tx, ty, wood, clay, iron, startName, targetName] = ROUTE;
    const routeKey = sx + '|' + sy + '>' + tx + '|' + ty;

    // One queue for the whole page, shared by every delivery script that is open: requests go out one at a
    // time, and each one starts at least GAP_MS after the previous one has finished.
    const limiter = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    const AFTER_STOP = 'No more requests will be sent. Refresh the page and run the script again.';
    // ANY failed request ends everything. The reason is kept on the shared queue, so every delivery script open
    // in this page stops as well, and nothing is sent again until the page is refreshed.
    function halt(reason) {
        if (!limiter.halted) limiter.halted = reason || 'A request failed.';
        const e = new Error('Stopped. ' + limiter.halted + ' ' + AFTER_STOP);
        e.halt = true;
        return e;
    }
    function gameRequest(url, options) {
        const run = async () => {
            if (limiter.halted) throw halt();
            for (let wait; (wait = limiter.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (limiter.halted) throw halt();
            let res, text;
            try {
                res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                text = res.type === 'opaqueredirect' ? '' : await res.text();
            } catch (e) {
                throw halt('Network error (' + (e && e.message ? e.message : e) + ').');
            } finally {
                limiter.last = Date.now();
            }
            if (res.type !== 'opaqueredirect' && !res.ok) throw halt('The game answered HTTP ' + res.status + '.');
            if (/bot[_-]?protect|bot_check|botprotection|captcha/i.test(text)) throw halt('Bot protection appeared.');
            return { res, text };
        };
        const result = limiter.tail.then(run);
        limiter.tail = result.catch(() => {});
        return result;
    }

    function routeBody() {
        const p = new URLSearchParams();
        p.append('start_x', sx);
        p.append('start_y', sy);
        p.append('start_input_target', sx + '|' + sy);
        p.append('target_x', tx);
        p.append('target_y', ty);
        p.append('target_input_target', tx + '|' + ty);
        p.append('resources[wood]', wood);
        p.append('resources[stone]', clay);
        p.append('resources[iron]', iron);
        for (let d = 1; d <= 7; d++) p.append('days[' + d + ']', 1);
        if (RECURRING) p.append('is_recurring', 1);
        p.append('time', ROUTE_TIME);
        if (ARRIVAL_TIME) p.append('is_arrival_time', 1);
        p.append('h', game_data.csrf);
        return p.toString();
    }

    function findRoute(doc) {
        const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;
        const coordOf = (cell) => {
            const m = [...cell.textContent.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            return m ? m[1] + '|' + m[2] : '';
        };
        for (const cb of doc.querySelectorAll('input[name="trading_routes[]"]')) {
            const c = cb.closest('tr').cells;
            if (coordOf(c[1]) + '>' + coordOf(c[2]) !== routeKey) continue;
            const res = (type) => { const icon = c[3].querySelector('.icon.header.' + type); return icon ? toInt(icon.parentElement.textContent) : 0; };
            const m = c[3].querySelector('span[title]');
            return { routeId: toInt(cb.value), wood: res('wood'), clay: res('stone'), iron: res('iron'), merchants: m ? m.getAttribute('title') : '', time: c[5].textContent.trim(), next: c[6].textContent.trim() };
        }
        return null;
    }

    const panel = document.createElement('div');
    panel.id = 'dlv_test_panel';
    panel.style.cssText = 'position:fixed;top:60px;right:20px;width:400px;z-index:99999;background:#f4e4bc;border:2px solid #7d510f;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.45);font:13px Verdana,Arial,sans-serif;color:#3e2b0d';
    panel.innerHTML =
        '<div style="background:#c1a264;padding:7px 10px;font-weight:bold;display:flex;justify-content:space-between;align-items:center;border-radius:4px 4px 0 0">' +
        '<span>Delivery route test</span><a href="#" id="dlv_t_close" style="color:#3e2b0d;text-decoration:none;font-size:16px">&times;</a></div>' +
        '<div style="padding:10px"><div id="dlv_t_route" style="margin-bottom:8px"></div>' +
        '<input type="button" class="btn" id="dlv_t_go" value="Create this route">' +
        '<div id="dlv_t_out" style="margin-top:8px;font-size:12px;line-height:1.5"></div></div>';
    document.body.appendChild(panel);
    const q = (id) => panel.querySelector('#' + id);
    q('dlv_t_route').innerHTML = '<b></b> &rarr; <b></b><br>' + fmt(wood) + ' wood, ' + fmt(clay) + ' clay, ' + fmt(iron) + ' iron, every day, recurring (' + ROUTE_TIME + ')';
    q('dlv_t_route').querySelectorAll('b')[0].textContent = startName + ' (' + sx + '|' + sy + ')';
    q('dlv_t_route').querySelectorAll('b')[1].textContent = targetName + ' (' + tx + '|' + ty + ')';
    const say = (msg, color) => {
        const d = document.createElement('div');
        d.textContent = msg;
        if (color) d.style.color = color;
        q('dlv_t_out').appendChild(d);
    };
    const btn = q('dlv_t_go');

    async function run() {
        btn.disabled = true;
        try {
            const url = game_data.link_base_pure.replace(/village=\d+/, 'village=' + startId) + 'am_market&trading_routes&action=new&mode=market';
            say('Sending 1 request...');
            const { res, text } = await gameRequest(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: routeBody(),
                redirect: 'manual',
            });
            console.log('[delivery test] POST', url, 'response type:', res.type, 'status:', res.status);
            if (text) {
                const err = new DOMParser().parseFromString(text, 'text/html').querySelector('.error_box');
                if (err) throw halt('The game refused the route: "' + err.textContent.trim().replace(/\s+/g, ' ') + '"');
            }
            say('Request sent (' + (res.type === 'opaqueredirect' ? 'redirect' : 'HTTP ' + res.status) + '). Checking the route list...');
            const page = await gameRequest(game_data.link_base_pure + 'am_market&group=0');
            const doc = new DOMParser().parseFromString(page.text, 'text/html');
            if (!doc.querySelector('form[name="market"]')) throw halt('The Market Manager page did not come back for the check (logged out, or Account Manager not active).');
            const found = findRoute(doc);
            if (found) {
                say('SUCCESS: the route exists (id ' + found.routeId + ').', '#2e6b00');
                say('Listed as ' + fmt(found.wood) + ' / ' + fmt(found.clay) + ' / ' + fmt(found.iron) + ', ' + found.merchants + ', time ' + found.time + ', next delivery ' + found.next + '.');
                if (found.wood !== wood || found.clay !== clay || found.iron !== iron) say('Note: the listed amounts differ from the plan.', '#b00000');
                if (window.UI && UI.SuccessMessage) UI.SuccessMessage('Test route created', 4000);
            } else {
                say('NOT FOUND: the request was sent but the route is not in the list. Nothing else was changed.', '#b00000');
                if (window.UI && UI.ErrorMessage) UI.ErrorMessage('Test route was not created', 5000);
            }
        } catch (e) {
            say(e.halt ? e.message : 'Error: ' + e.message, '#b00000');
        }
    }

    btn.addEventListener('click', run, { once: true });
    const onKey = (e) => { if (e.key === 'Enter' && e.target === btn && !btn.disabled) { e.preventDefault(); btn.click(); } };   // only while the button itself has the focus
    window.addEventListener('keydown', onKey);
    q('dlv_t_close').addEventListener('click', (e) => { e.preventDefault(); window.removeEventListener('keydown', onKey); panel.remove(); });
    btn.focus();
})();
