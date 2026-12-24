// ==================================================================== higamy game kit
// Requests to the game and reading its pages, shared by all higamy scripts that need your villages.
//   - Requests go out one at a time, at least 250 ms after the previous one has finished.
//   - Nothing is requested unless the player presses a button.
//   - If anything goes wrong, everything stops until the page is refreshed. Nothing is tried again.
function higamyGame(ui, scriptKey) {
    const GAP_MS = 250;             // pause between requests; the game rejects requests closer together than 200 ms
    const ANSWER_MS = 20000;        // a send with no answer in this time counts as failed
    const CACHE_HOURS = 12;         // how long mine levels are remembered
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const toDoc = (html) => new DOMParser().parseFromString(html, 'text/html');
    const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;

    // ---------------------------------------------------------------- remembered settings (this browser only)
    // Kept per world and player, so another account played in the same browser has its own.
    const store = 'higamy_' + (game_data.world || 'world') + '_' + ((game_data.player && game_data.player.id) || 0) + '_';
    const load = (key) => { try { return JSON.parse(localStorage.getItem(store + key) || 'null'); } catch (e) { return null; } };
    const save = (key, value) => { try { localStorage.setItem(store + key, JSON.stringify(value)); } catch (e) { /* storage is full or off: nothing is remembered */ } };
    const recent = (c) => (c && Date.now() - c.at < CACHE_HOURS * 3600 * 1000 ? c : null);

    // Is a paid feature active? Only a clear "no" from the game counts as no.
    const hasFeature = (name) => { const f = game_data.features && game_data.features[name]; return !f || f.active !== false; };

    // ---------------------------------------------------------------- requests
    // One queue for the whole page, so two higamy scripts that are open together also take turns.
    const queue = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
    let closed = false;             // the window was closed: nothing further is sent for it
    let busy = false, changed = () => {};
    function halt(reason) {
        if (!queue.halted) queue.halted = reason || 'A request failed.';
        ui.stop('Stopped', queue.halted + ' Nothing more will be sent. Refresh the page and run the script again.');
        changed();
        const e = new Error(queue.halted);
        e.halt = true;
        return e;
    }
    function inTurn(run) {
        const result = queue.tail.then(async () => {
            if (queue.halted) throw halt();
            for (let wait; (wait = queue.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
            if (queue.halted) throw halt();
            if (closed) { const c = new Error('Stopped because the window was closed.'); c.closed = true; throw c; }
            try { return await run(); } finally { queue.last = Date.now(); }
        });
        queue.tail = result.catch(() => {});
        return result;
    }
    // One player action from start to end. While it runs, other presses are ignored. `sending` is true for actions that
    // change something in the game: then even an unexpected error stops everything.
    async function action(work, sending) {
        if (queue.halted) { halt(); return; }           // possibly stopped by another higamy script on this page
        if (busy) return;
        busy = true;
        try { await work(); } catch (e) {
            if (sending && !e.halt && !e.closed) halt('Unexpected error (' + e.message + ').');
            else ui.message(e.halt ? '' : e.message, true);
        }
        busy = false;
        changed();
    }
    // `doing` ends the sentence "... while <doing>" that the player sees if the request fails.
    const wrongPage = (doing) => halt('The game sent a different page than expected while ' + doing + '. You may be logged out, or the game may be waiting for you to confirm something.');
    function request(url, doing, options) {
        return inTurn(async () => {
            let res, text;
            try {
                res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                text = res.type === 'opaqueredirect' ? '' : await res.text();
            } catch (e) {
                throw halt('Network error while ' + doing + ' (' + ((e && e.message) || e) + ').');
            }
            if (res.type !== 'opaqueredirect' && !res.ok) throw halt('The game answered with an error (HTTP ' + res.status + ') while ' + doing + '.');
            // A bot check instead of the page: stop like for any other wrong page. The player deals with it in the game.
            if (/bot[_-]?protect|bot_check|botprotection|captcha/i.test(text)) throw wrongPage(doing);
            return { res, text };
        });
    }
    // The market's "request resources": one village asks several of your villages. Sent with the game's own function.
    const canRequestResources = () => typeof TribalWars !== 'undefined' && !!TribalWars && typeof TribalWars.post === 'function';
    function requestResources(targetId, data, doing) {
        return inTurn(async () => {
            let answer;
            try {
                answer = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('no answer within ' + ANSWER_MS / 1000 + ' seconds')), ANSWER_MS);
                    TribalWars.post('market', { village: targetId, ajaxaction: 'call', h: game_data.csrf }, data,
                        (a) => { clearTimeout(timer); resolve(a); },
                        (err) => { clearTimeout(timer); const why = typeof err === 'string' ? err : err && (err.error || err.message); reject(new Error('the game refused it' + (why ? ': "' + why + '"' : ''))); });
                });
            } catch (e) {
                throw halt('A request failed while ' + doing + ' (' + ((e && e.message) || e) + ').');
            }
            if (answer && answer.error) throw halt('The game refused the request while ' + doing + ': "' + answer.error + '"');
            return answer;
        });
    }

    // ---------------------------------------------------------------- reading game pages
    const overviewUrl = (mode, group, page) => game_data.link_base_pure + 'overview_villages&mode=' + mode + '&group=' + group + '&page=' + page;
    function parseGroups(doc) {
        const out = new Map();
        for (const el of doc.querySelectorAll('.group-menu-item')) {
            const id = el.getAttribute('data-group-id');
            if (id != null && !out.has(id)) out.set(id, { id, name: el.textContent.trim().replace(/^[\[>]\s*|\s*[\]<]$/g, '') });
        }
        return [...out.values()];
    }
    // Rows of the production overview: stock, warehouse, merchants at home and in all, bonus villages
    function parseProduction(doc) {
        const villages = [];
        for (const row of doc.querySelectorAll('#production_table .row_a, #production_table .row_b')) {
            const label = row.querySelector('.quickedit-vn'), nameEl = row.querySelector('.quickedit-label'), market = row.querySelector("a[href*='screen=market']");
            if (!label || !nameEl) continue;
            const text = nameEl.textContent.trim(), m = [...text.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
            if (!m) continue;
            const bonusEl = row.querySelector('.bonus_icon'), bonus = bonusEl ? bonusEl.getAttribute('title') || '' : '';
            // "30% more resources are produced (all resource types)" or "100% higher clay production" (English wording;
            // on other markets a production bonus is not recognised and counts as none)
            const all = /(\d+)% more resources are produced/.exec(bonus), one = /(\d+)% higher (wood|clay|iron) production/.exec(bonus);
            const held = (type) => { const el = row.cells[3] && row.cells[3].querySelector('.' + type); return el ? toInt(el.textContent) : 0; };
            const merchants = market ? market.textContent.split('/') : ['0', '0'];
            villages.push({
                id: toInt(label.getAttribute('data-id')), name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K\d+\s*$/, ''), x: +m[1], y: +m[2],
                capacity: toInt(row.cells[4] ? row.cells[4].textContent : 0), home: toInt(merchants[0]), merchants: toInt(merchants[1]),
                stock: [held('wood'), held('stone'), held('iron')], storageBonus: /storage/i.test(bonus),
                prodBonus: ['wood', 'clay', 'iron'].map((r) => (all ? +all[1] / 100 : 0) + (one && one[2] === r ? +one[1] / 100 : 0)),
            });
        }
        const head = doc.querySelector('#production_table th:nth-child(2)'), count = head && /\((\d+)\)/.exec(head.textContent);
        return { villages, expected: count ? +count[1] : null };
    }
    // Reading a page for a group changes the group selected in the game. restoreGroup() puts yours back at the end.
    const myGroup = game_data.group_id == null ? null : String(game_data.group_id);
    let selected = myGroup;
    async function readOverview(mode, group, page, tableId, doing) {
        selected = String(group);
        const doc = toDoc((await request(overviewUrl(mode, group, page), doing)).text);
        // an empty group has the group menu but no table
        if (!doc.querySelector(tableId) && !doc.querySelector('.group-menu-item')) throw wrongPage(doing);
        return doc;
    }
    async function restoreGroup() {
        if (myGroup == null || selected === myGroup) return;
        await readOverview('prod', myGroup, 0, '#production_table', 'switching back to your selected group');
    }
    // All villages of a group ('0' = all). One request; if the game splits the list into pages anyway, the others are
    // read too. A list that is too short is an error, never a result.
    async function readVillages(group, label) {
        const doing = 'reading ' + label, doc = await readOverview('prod', group, -1, '#production_table', doing);
        const got = parseProduction(doc), byId = new Map(got.villages.map((v) => [v.id, v]));
        if (got.expected != null && byId.size < got.expected) {
            const pages = Math.max(doc.querySelectorAll('.paged-nav-item').length, 1);
            for (let p = 0; p <= pages && byId.size < got.expected; p++) parseProduction(await readOverview('prod', group, p, '#production_table', doing)).villages.forEach((v) => byId.set(v.id, v));
            if (byId.size < got.expected) throw halt('Only ' + byId.size + ' of ' + got.expected + ' villages came back while ' + doing + '.');
        }
        return { villages: [...byId.values()], groups: parseGroups(doc) };
    }
    // World speed and base mine production. Asked for once per world, then remembered.
    async function readWorld() {
        const known = load('world');
        if (known && known.speed > 0) return known;
        const { text } = await request('/interface.php?func=get_config', 'reading the world settings');
        if (!/<config[\s>]/.test(text)) throw wrongPage('reading the world settings');
        const num = (tag) => { const m = text.match(new RegExp('<' + tag + '>\\s*([\\d.]+)\\s*</' + tag + '>')); return m ? +m[1] : null; };
        const speed = num('speed') || 1;
        const world = { speed, baseProd: num('base_production') || 30, minutesPerField: Math.round((6 / speed) * 1000) / 1000 };   // merchants: 6 minutes per field at speed 1
        save('world', world);
        return world;
    }
    // What one mine produces per hour: base x 1.163118^(level - 1) x world speed (level 30 = 2,400 at speed 1)
    const mineRate = (level, world) => (level > 0 ? world.baseProd * Math.pow(1.163118, level - 1) : 5) * world.speed;
    // Mine levels per village from the buildings overview, remembered for some hours. A village whose levels cannot be
    // read counts as level 30.
    function parseMines(doc) {
        const out = new Map();
        for (const row of doc.querySelectorAll('#buildings_table tr')) {
            const label = row.querySelector('.quickedit-vn');
            if (!label) continue;
            const levels = ['wood', 'stone', 'iron'].map((b) => { const cell = row.querySelector('td.b_' + b), m = cell && /\d+/.exec(cell.textContent); return m && +m[0] <= 30 ? +m[0] : null; });
            if (levels.every((x) => x != null)) out.set(toInt(label.getAttribute('data-id')), levels);
        }
        return out;
    }
    async function readMines(neededIds) {
        const known = recent(load('mines'));
        if (known && neededIds.every((id) => known.levels[id])) return new Map(Object.keys(known.levels).map((id) => [+id, known.levels[id]]));
        const doing = 'reading the mine levels', doc = await readOverview('buildings', '0', -1, '#buildings_table', doing), mines = parseMines(doc);
        const head = doc.querySelector('#buildings_table tr'), count = head && /\((\d+)\)/.exec(head.textContent), pages = doc.querySelectorAll('.paged-nav-item').length;
        for (let p = 0; pages > 0 && count && p <= pages && mines.size < +count[1]; p++) parseMines(await readOverview('buildings', '0', p, '#buildings_table', doing)).forEach((v, k) => mines.set(k, v));
        neededIds.forEach((id) => { if (!mines.has(id)) mines.set(id, [30, 30, 30]); });
        save('mines', { at: Date.now(), levels: Object.fromEntries(mines) });
        return mines;
    }
    // Wood, clay and iron per hour: mine levels, world speed, your account's bonus (in %) and bonus villages
    const production = (v, mines, world, bonusPct) => (mines.get(v.id) || [30, 30, 30]).map((level, r) => mineRate(level, world) * (1 + bonusPct / 100 + (v.prodBonus ? v.prodBonus[r] : 0)));

    // ---------------------------------------------------------------- mint villages and the groups that send to them
    // The same block of settings in every script, remembered for all of them together. The village and group names come
    // from the last time they were read; "Read my villages" reads them again.
    const mintsHtml = '<p class="hg-help" ' + ui.idAttr('mhelp') + '>Choose each village where you mint coins, and the group of villages that send to it. A village in more than one group sends to the nearest mint.</p>' +
        '<div class="hg-scroll" style="margin:6px 0" ' + ui.idAttr('mbox') + '><table class="hg-list"><thead><tr><th>Mint village</th><th>Group that sends to it</th><th></th></tr></thead><tbody' + ui.idAttr('mints') + '></tbody></table></div>' +
        '<div class="hg-line">' + ui.button('madd', 'Add a mint') + ui.button('mread', 'Read my villages') + '<span' + ui.idAttr('mknown') + '></span></div>';
    function mintSettings(onRead) {
        const $ = ui.$, esc = ui.esc;
        let known = load('villages');
        const option = (value, label, on) => '<option value="' + esc(value) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>';
        // a group whose name shares a word with the mint village, or simply says "mint"
        function guessGroup(mintName) {
            const words = mintName.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 4 && w !== 'mint');
            let best = known.groups.length === 1 ? '0' : '', bestScore = 0;
            for (const g of known.groups) {
                const name = g.name.toLowerCase(), score = (words.some((w) => name.includes(w)) ? 2 : 0) + (name.includes('mint') ? 1 : 0);
                if (g.id !== '0' && score > bestScore) { bestScore = score; best = g.id; }
            }
            return best;
        }
        function addRow(mint, group) {
            const tr = document.createElement('tr');
            tr.innerHTML = '<td><select class="mint" aria-label="Mint village">' + option('', 'Choose the mint village', !mint) + known.villages.map((v) => option(v.id, v.name + ' (' + v.x + '|' + v.y + ')', String(v.id) === String(mint))).join('') + '</select></td>' +
                '<td><select class="group" aria-label="Group that sends to it">' + option('', 'Choose the group', !group) + known.groups.map((g) => option(g.id, g.id === '0' ? 'All villages' : g.name, String(g.id) === String(group))).join('') + '</select></td>' +
                '<td><button type="button" class="hg-btn" title="Remove this mint" aria-label="Remove this mint">&times;</button></td>';
            tr.querySelector('button').addEventListener('click', () => { tr.remove(); remember(); });
            tr.querySelector('.mint').addEventListener('change', (e) => {
                const g = tr.querySelector('.group'), v = known.villages.find((x) => String(x.id) === e.target.value);
                if (v && !g.value) g.value = guessGroup(v.name);
            });
            $('mints').appendChild(tr);
        }
        const rows = () => [...$('mints').rows].map((tr) => ({ mint: tr.querySelector('.mint').value, group: tr.querySelector('.group').value }));
        const remember = () => save('mints', rows());
        function show() {
            const chosen = $('mints').rows.length ? rows() : load('mints') || [];
            $('mints').textContent = '';
            $('mbox').hidden = $('madd').hidden = !known;
            $('mread').textContent = known ? 'Read my villages again' : 'Read my villages';
            $('mknown').textContent = known ? known.villages.length + ' villages, ' + (known.groups.length - 1) + ' groups' : 'Reads your village and group names. Nothing is sent.';
            if (!known) return;
            const ids = new Set(known.villages.map((v) => String(v.id))), groups = new Set(known.groups.map((g) => g.id));
            const valid = chosen.filter((r) => ids.has(String(r.mint)) || groups.has(String(r.group)));
            if (valid.length) valid.forEach((r) => addRow(ids.has(String(r.mint)) ? r.mint : '', groups.has(String(r.group)) ? r.group : ''));
            else {
                const likely = known.villages.filter((v) => /mint/i.test(v.name)).slice(0, 5);
                likely.forEach((v) => addRow(v.id, guessGroup(v.name)));
                if (!likely.length) addRow('', '');
            }
        }
        async function readAgain() {
            const world = await readWorld(), all = await readVillages('0', 'your village list');
            await restoreGroup();
            known = { at: Date.now(), groups: all.groups, villages: all.villages.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, prodBonus: v.prodBonus })).sort((a, b) => a.name.localeCompare(b.name)) };
            if (!known.groups.some((g) => g.id === '0')) known.groups.unshift({ id: '0', name: 'all' });
            save('villages', known);
            show();
            onRead(world);
        }
        $('madd').addEventListener('click', () => addRow('', ''));
        $('mints').addEventListener('change', remember);
        show();
        // Reads the villages of the chosen groups as they are now. Returns the mints, and the villages that send, each with
        // the number of its mint (the nearest one, if it is in more than one group). Call restoreGroup() afterwards.
        async function readNow() {
            const list = rows(), members = new Map(), byId = new Map();
            const fail = async (text) => { await restoreGroup(); throw new Error(text); };
            for (const group of new Set(list.map((r) => r.group))) {
                const g = known.groups.find((x) => x.id === group), label = group === '0' ? 'all your villages' : 'the group ' + (g ? g.name : group);
                ui.message('Reading ' + label + '\u2026');
                const got = await readVillages(group, label);
                members.set(group, new Set(got.villages.map((v) => v.id)));
                got.villages.forEach((v) => byId.set(v.id, v));
            }
            if (list.some((r) => !byId.has(+r.mint))) {         // a mint that is not in any of the groups
                ui.message('Reading the mint villages\u2026');
                (await readVillages('0', 'the mint villages')).villages.forEach((v) => { if (list.some((r) => +r.mint === v.id)) byId.set(v.id, v); });
            }
            const mints = list.map((r) => byId.get(+r.mint)), senders = [];
            if (mints.some((m) => !m)) await fail('A mint village was not found. Press "Read my villages again".');
            for (const v of byId.values()) {
                if (mints.includes(v)) continue;
                let mint = -1, nearest = Infinity;
                list.forEach((r, k) => { const d = Math.hypot(v.x - mints[k].x, v.y - mints[k].y); if (members.get(r.group).has(v.id) && d < nearest) { nearest = d; mint = k; } });
                if (mint >= 0) senders.push(Object.assign({}, v, { mint }));
            }
            if (!senders.length) await fail('The chosen groups contain no villages apart from the mints.');
            return { mints, senders };
        }
        return {
            ready: () => !!known,
            readAgain, readNow,
            villages: () => (known ? known.villages : []),
            // null if the rows can be used, else what is wrong with them
            problem() {
                const r = rows();
                if (!r.length || r.some((x) => !x.mint || !x.group)) return 'Choose a mint village and a group in every row.';
                return new Set(r.map((x) => x.mint)).size < r.length ? 'Each mint village can only be listed once.' : null;
            },
            remember,
        };
    }
    // The production bonus this account seems to have, from the village the player is in (for the settings)
    function seenBonus(world, villages) {
        const here = game_data.village || {}, level = here.buildings ? +here.buildings.wood : 0;
        if (!(level > 0) || !(here.wood_prod > 0)) return null;
        const row = villages.find((v) => v.id === here.id), pct = Math.round(((here.wood_prod * 3600) / mineRate(level, world) - 1 - (row && row.prodBonus ? row.prodBonus[0] : 0)) * 100);
        return pct >= 0 && pct <= 300 ? pct : null;
    }

    return {
        GAP_MS, load: (k) => load(scriptKey + '_' + k), save: (k, v) => save(scriptKey + '_' + k, v), knownWorld: () => load('world'), hasFeature,
        halt, wrongPage, request, requestResources, canRequestResources, toDoc, toInt,
        stopped: () => !!queue.halted, showStop: () => { if (queue.halted) halt(); }, onChange: (f) => { changed = f; }, action, setClosed: (c) => { closed = c; },
        useGroup: (g) => { selected = String(g); }, readOverview, restoreGroup, readVillages, readWorld, readMines, production, seenBonus, mintsHtml, mintSettings,
    };
}
