// ==================================================================== higamy UI kit
// The window, tabs, fields, buttons, tables and village map that all higamy scripts share.
// Nothing in this part talks to the game.
function higamyUI(o) {
    // o: { id, name, version, needs (what the player must have), help: [[heading, html], ...], onClose }
    // Help is required: it becomes the last tab, and the Help button in the title bar opens it.
    if (!o.help || !o.help.length) throw new Error('higamyUI: every script needs help text');

    // The higamy logo (72 x 72 WebP). It is written into the code so that nothing is loaded from another site.
    const LOGO = '/*LOGO*/';

    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const fmt = (n) => Number(Math.round(n)).toLocaleString('en-GB');

    // Every rule starts with the window's own id (written as § here), so nothing else on the page changes. And every class
    // starts with hg-, so that no style of the game changes this window: it has a rule for .done, for example.
    const CSS = `
§ { position: fixed; left: 50%; top: 40px; transform: translateX(-50%); z-index: 99990; box-sizing: border-box; width: min(920px, calc(100vw - 16px)); max-height: calc(100vh - 56px); display: flex; flex-direction: column; background: #e3d5b3; color: #2f1d08; border: 5px solid #603000; border-radius: 10px; box-shadow: 0 12px 40px rgba(20, 8, 0, .5); font: 12px/1.45 Verdana, Arial, sans-serif; text-align: left; }
§ *, § *::before { box-sizing: border-box; }
§ [hidden], §.hg-min > :not(.hg-top) { display: none !important; }
§ :focus-visible { outline: 2px solid #8e2a1b; outline-offset: 2px; }
§ button, § input, § select, § textarea { font: inherit; }
§ p { margin: 0; }
§ .hg-top { display: flex; align-items: center; gap: 10px; background: #c1a264; padding: 8px 12px; border-radius: 4px 4px 0 0; cursor: move; user-select: none; touch-action: none; }
§ .hg-logo { flex: none; display: block; width: 36px; height: 36px; border: 1px solid #2b1a08; border-radius: 6px; }
§ .hg-name { font-size: 19px; font-weight: bold; }
§ .hg-name small { font-size: 11px; font-weight: normal; color: #4f3818; }
§ .hg-tools { margin-left: auto; white-space: nowrap; }
§ .hg-tools button { background: none; border: 0; border-radius: 3px; padding: 2px 8px; color: #603000; font-size: 16px; font-weight: bold; cursor: pointer; }
§ .hg-tools button[data-act=help] { font-size: 12px; text-decoration: underline; vertical-align: 2px; }
§ .hg-tools button:hover { background: rgba(96, 48, 0, .16); }
§ .hg-tabs { display: flex; flex-wrap: wrap; gap: 4px; background: #c1a264; padding: 0 12px; }
§ .hg-tabs button { border: 0; background: rgba(255, 248, 230, .45); color: #603000; font-weight: bold; padding: 7px 16px; border-radius: 6px 6px 0 0; cursor: pointer; }
§ .hg-tabs button[aria-selected="true"] { background: #e3d5b3; }
§ .hg-in { padding: 14px; overflow: auto; flex: 1 1 auto; min-height: 0; }
§ .hg-pane { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
§ .hg-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 3px 14px; padding: 7px 14px 8px; color: #6a4d28; font-size: 11px; border-top: 1px solid #c9b078; }
§ .hg-stop { margin: 12px 14px 0; border-radius: 4px; padding: 9px 12px; background: #9c1c0d; color: #fff; }
§ .hg-helptext { background: #fff8e6; border: 1px solid #c1a264; border-radius: 6px; padding: 4px 16px 14px; line-height: 1.6; }
§ .hg-helptext .hg-title { display: block; font-size: 14px; color: #603000; margin: 12px 0 3px; }
§ .hg-helptext ol, § .hg-helptext ul { margin: 0; padding-left: 22px; }
§ .hg-helptext li { margin: 2px 0; }
§ .hg-stop b { display: block; font-size: 13px; }
§ fieldset { border: 1px solid #c1a264; border-radius: 6px; margin: 0; padding: 6px 12px 12px; background: rgba(255, 248, 230, .5); min-width: 0; }
§ legend { font-weight: bold; padding: 0 8px; color: #2f1d08; }
§ .hg-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; align-items: start; }
§ .hg-row { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; align-items: center; padding: 5px 0; }
§ .hg-help { grid-column: 1 / -1; color: #6a4d28; font-size: 11px; }
§ .hg-unit { color: #6a4d28; margin-left: 5px; }
§ .hg-choice { display: flex; gap: 6px; align-items: baseline; padding: 1px 0; }
§ input[type=number], § input[type=datetime-local], § select, § textarea { background: #fff; color: #2f1d08; border: 1px solid #a98b55; border-radius: 3px; padding: 4px 6px; max-width: 100%; }
§ input[type=number] { width: 72px; text-align: right; }
§ textarea { width: 100%; resize: vertical; font: 12px Consolas, monospace; background: #fff8e6; }
§ details { border: 1px solid #c1a264; border-radius: 6px; background: rgba(255, 248, 230, .5); padding: 7px 12px; }
§ summary { cursor: pointer; font-weight: bold; }
§ .hg-main { border: 1px solid #1d3a0a; border-radius: 5px; background: #3f6b1f; color: #fff; font-size: 16px; font-weight: bold; padding: 11px 30px; cursor: pointer; }
§ .hg-main:hover { background: #4d8027; }
§ .hg-main.hg-wait { position: relative; background: #5d7a47; cursor: progress; }
§ .hg-main.hg-wait::before { content: ""; position: absolute; left: 8px; top: 50%; width: 14px; height: 14px; margin-top: -7px; border: 2px solid rgba(255, 255, 255, .35); border-top-color: #fff; border-radius: 50%; animation: hg-spin .8s linear infinite; }
@keyframes hg-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { § .hg-main.hg-wait::before { animation-duration: 3s; } }
§ .hg-btn { border: 1px solid #a98b55; border-radius: 5px; background: #fff8e6; color: #603000; font-weight: bold; padding: 5px 12px; cursor: pointer; }
§ .hg-btn:hover { background: #fff; }
§ .hg-main:disabled, § .hg-btn:disabled { background: #b3a58f; border-color: #8d7f6b; color: #f5efe2; cursor: default; }
§ .hg-line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
§ .hg-bad { color: #9c1c0d; font-weight: bold; }
§ .hg-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 1px; border: 1px solid #d3b983; border-radius: 4px; background: #fff8e6; overflow: hidden; }
§ .hg-stats div { box-shadow: 0 0 0 1px #d3b983; padding: 7px 12px; font-size: 11px; color: #6a4d28; }
§ .hg-stats b { display: block; font-size: 17px; color: #2f1d08; font-variant-numeric: tabular-nums; }
§ .hg-go { display: grid; justify-items: center; gap: 8px; text-align: center; background: #fff8e6; border: 1px solid #c1a264; border-radius: 8px; padding: 14px; }
§ .hg-next { min-height: 35px; }
§ .hg-bar { width: 100%; height: 14px; border: 1px solid #d3b983; border-radius: 7px; background: #f4e4bc; overflow: hidden; }
§ .hg-bar i { display: block; height: 100%; width: 0; background: #3f6b1f; }
§ .hg-log { max-height: 84px; overflow: auto; width: 100%; text-align: left; font-size: 11px; color: #6a4d28; }
§ .hg-empty { border: 1px dashed #b99a5f; border-radius: 4px; padding: 26px 18px; text-align: center; color: #6a4d28; }
§ .hg-scroll { overflow: auto; max-height: 300px; border: 1px solid #d3b983; border-radius: 4px; background: #fff8e6; }
§ .hg-list { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
§ .hg-list th { position: sticky; top: 0; z-index: 1; background: #c1a264 !important; color: #2f1d08; text-align: left; padding: 5px 8px; white-space: nowrap; }
§ .hg-list td { background: #fff8e6; padding: 4px 8px; border-top: 1px solid #ecdcb4; white-space: nowrap; }
§ .hg-list .hg-number { text-align: right; }
§ .hg-list td.hg-long { white-space: normal; min-width: 240px; }
§ .hg-list .hg-is-done td { background: #dcefc4; }
§ .hg-list .hg-is-sent td { background: #eef3c9; }
§ .hg-list .hg-is-old td { background: #e7e2d6; }
§ .hg-list .hg-is-next td { background: #ffe39a; font-weight: bold; }
§ .hg-list .hg-is-bad td { background: #f3c3b8; font-weight: bold; }
§ .hg-mapbox { position: relative; }
§ canvas { display: block; width: 100%; background: #fff8ee; border: 1px solid #d3b983; border-radius: 4px; cursor: crosshair; }
§ .hg-tip { position: absolute; z-index: 2; pointer-events: none; background: #f4e4bc; border: 1px solid #603000; border-radius: 3px; padding: 6px 9px; width: max-content; max-width: min(400px, 92%); line-height: 1.45; box-shadow: 0 3px 10px rgba(47, 29, 8, .35); }
§ .hg-key { display: flex; flex-wrap: wrap; gap: 4px 14px; color: #6a4d28; font-size: 11px; }
§ .hg-key span { display: inline-flex; align-items: center; gap: 5px; }
§ .hg-key svg { width: 15px; height: 15px; }
§ .hg-detail { background: #fff8e6; border: 1px solid #d3b983; border-radius: 4px; padding: 8px 10px; min-height: 58px; }
`;
    const style = document.createElement('style');
    style.textContent = CSS.replace(/§/g, '#' + o.id);
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = o.id;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', o.name);
    const $ = (id) => root.querySelector('#' + o.id + '_' + id);
    const idAttr = (id) => ' id="' + o.id + '_' + id + '"';

    // ---------------------------------------------------------------- pieces of the page, as HTML
    // field: { id, label, type: number | datetime-local | radio | checkbox, value, unit, help, min, max, step, options: [[value, label]], cls }
    function field(f) {
        const help = f.help ? '<p class="hg-help">' + f.help + '</p>' : '', name = o.id + '_' + f.id;
        const open = '<div class="hg-row' + (f.cls ? ' ' + f.cls : '') + '">';
        if (f.type === 'checkbox') return open + '<label class="hg-choice"><input type="checkbox"' + idAttr(f.id) + (f.value ? ' checked' : '') +
            '> <span>' + f.label + '</span></label>' + help + '</div>';
        if (f.type === 'radio') {
            return open + '<span>' + f.label + '</span><div>' +
                f.options.map(([v, l]) => '<label class="hg-choice"><input type="radio" name="' + name + '" value="' + v + '"' +
                (v === f.value ? ' checked' : '') + '> <span>' + l + '</span></label>').join('') + '</div>' + help + '</div>';
        }
        const limits = ['min', 'max', 'step'].map((k) => (f[k] == null ? '' : ' ' + k + '="' + f[k] + '"')).join('');
        return open + '<label for="' + name + '">' + f.label + '</label><div><input type="' + f.type + '"' + idAttr(f.id) + limits + ' value="' +
            (f.value == null ? '' : f.value) + '">' + (f.unit ? '<span class="hg-unit">' + f.unit + '</span>' : '') + '</div>' + help + '</div>';
    }
    const section = (title, html, cls) => '<fieldset' + (cls ? ' class="' + cls + '"' : '') + '><legend>' + title + '</legend>' + html +
        '</fieldset>';
    const more = (title, html) => '<details><summary>' + title + '</summary>' + html + '</details>';
    const button = (id, label, main) => '<button type="button" class="' + (main ? 'hg-main' : 'hg-btn') + '"' + idAttr(id) + '>' + label +
        '</button>';
    const empty = (id, text) => '<div class="hg-empty"' + idAttr(id) + '>' + text + '</div>';
    const stats = (cards) => cards.map(([value, label]) => '<div><b>' + value + '</b>' + label + '</div>').join('');
    // The one large button, what it will do next, and how far along it is. Ids: go, next, bar, status, log.
    const goPanel = (label, extra) => '<div class="hg-go">' + button('go', label, true) + '<div class="hg-next"' + idAttr('next') +
        '></div><div class="hg-bar"><i' + idAttr('bar') + '></i></div><div><b' + idAttr('status') + '></b></div>' + (extra || '') +
        '<div class="hg-log"' + idAttr('log') + '></div></div>';
    // columns: [title, isNumber]; rows: arrays of plain text. Row n can be found again with rowAt(id, n).
    function table(id, columns, rows) {
        const cls = columns.map((c) => (c[1] ? ' class="' + (c[1] === 'wrap' ? 'hg-long' : 'hg-number') + '"' : ''));
        $(id).innerHTML = '<table class="hg-list"><thead><tr>' + columns.map((c, i) => '<th' + cls[i] + '>' + c[0] + '</th>').join('') +
            '</tr></thead><tbody>' +
            rows.map((r) => '<tr>' + r.map((cell, i) => '<td' + cls[i] + '>' + esc(cell) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    }
    const rowsOf = (id) => [...$(id).querySelectorAll('tbody tr')];
    // Colours one row and writes its status (2nd column); the next one is kept in view
    function markRow(id, tr, state, text) {
        const look = state ? 'hg-is-' + state : '';
        if (tr.className !== look) tr.className = look;
        const cell = tr.cells[1];
        if (cell.textContent !== text) cell.textContent = text;
        if (state === 'next') { const box = $(id), top = tr.offsetTop - 60; if (Math.abs(box.scrollTop - top) > 90) box.scrollTop = top; }
    }

    // ---------------------------------------------------------------- the window
    function showTab(key) {
        root.querySelectorAll('.hg-pane[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== key; });
        root.querySelectorAll('.hg-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
    }
    // tabs: [{ key, label, html }]; the Help tab is added here
    function build(scriptTabs) {
        const tabs = scriptTabs.concat({ key: 'help', label: 'Help',
            html: '<div class="hg-helptext">' + o.help.map(([heading, html]) => '<b class="hg-title">' + heading + '</b>' + html).join('') + '</div>' });
        const tool = (act, sign, label) => '<button type="button" data-act="' + act + '" title="' + label + '" aria-label="' + label + '">' + sign +
            '</button>';
        root.innerHTML =
            '<div class="hg-top"><img class="hg-logo" src="' + LOGO + '" alt="higamy"><span class="hg-name">' + o.name + ' <small>v' + o.version +
                '</small></span>' +
            '<span class="hg-tools">' + tool('help', 'Help', 'What this script does and how to use it') + tool('min', '&minus;', 'Minimise') +
                tool('close', '&times;', 'Close') + '</span></div>' +
            '<div class="hg-tabs" role="tablist">' +
                tabs.map((t) => '<button type="button" role="tab" data-tab="' + t.key + '">' + t.label + '</button>').join('') + '</div>' +
            '<div class="hg-stop"' + idAttr('stop') + ' role="alert" hidden></div>' +
            '<div class="hg-in">' + tabs.map((t) => '<div class="hg-pane" data-pane="' + t.key + '">' + t.html + '</div>').join('') + '</div>' +
            '<div class="hg-foot"><span>Made by higamy</span><span>' + o.needs + '</span></div>';
        // Several higamy windows can be open: each new one is a little lower, and the one that is used comes to the front
        const others = document.querySelectorAll('.hg-window:not([hidden])').length;
        root.className = 'hg-window';
        if (others) root.style.top = 40 + 34 * others + 'px';
        root.addEventListener('pointerdown', toFront, true);
        document.body.appendChild(root);
        toFront();
        root.querySelector('.hg-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
        root.querySelector('.hg-tools').addEventListener('click', (e) => {
            const b = e.target.closest('[data-act]');
            if (!b) return;
            if (b.dataset.act === 'help') { root.classList.remove('hg-min'); showTab('help'); }
            if (b.dataset.act === 'min') root.classList.toggle('hg-min');
            if (b.dataset.act === 'close') { root.hidden = true; if (o.onClose) o.onClose(); }
        });
        // drag by the title bar, never off the screen
        root.querySelector('.hg-top').addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            const box = root.getBoundingClientRect(), dx = e.clientX - box.left, dy = e.clientY - box.top;
            const move = (m) => {
                root.style.transform = 'none';
                root.style.left = Math.max(60 - box.width, Math.min(window.innerWidth - 60, m.clientX - dx)) + 'px';
                root.style.top = Math.max(0, Math.min(window.innerHeight - 50, m.clientY - dy)) + 'px';
            };
            const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
        });
        showTab(tabs[0].key);
    }
    function toFront() {
        window.__higamyFront = (window.__higamyFront || 99990) + 1;
        root.style.zIndex = window.__higamyFront;
    }
    const show = () => { root.hidden = false; root.classList.remove('hg-min'); toFront(); };
    const stop = (title, text) => {
        const box = $('stop'); box.innerHTML = '<b></b><span></span>'; box.firstChild.textContent = title;
        box.lastChild.textContent = text; box.hidden = false; root.classList.remove('hg-min');
    };
    const unstop = () => { $('stop').hidden = true; };
    const message = (text, bad) => { $('msg').textContent = text; $('msg').className = bad ? 'hg-bad' : ''; };
    const log = (text, bad) => {
        const d = document.createElement('div'); d.textContent = text;
        if (bad) d.className = 'hg-bad'; $('log').prepend(d);
    };
    const progress = (done, total) => { $('bar').style.width = (total ? Math.round((100 * done) / total) : 0) + '%'; };

    // The send button: one press, one call of `run`. Enter works only while this button has the focus. Keeping Enter
    // down counts as pressing again (the browser repeats the key), but only if it was first pressed on this button, so
    // an Enter that was held on another button never carries over. `run` ignores a press while a request is under way.
    // `once`: holding the key counts as a single press. Returns a function after which a held key no longer counts.
    function onPress(btn, run, once) {
        let pressedHere = false;
        btn.addEventListener('click', run);
        window.addEventListener('keydown', (e) => { if (!e.repeat) pressedHere = e.key === 'Enter' && e.target === btn; }, true);
        window.addEventListener('keyup', () => { pressedHere = false; }, true);
        btn.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.metaKey) return;
            e.preventDefault();
            if (pressedHere && !btn.disabled && !(once && e.repeat)) run();
        });
        return () => { pressedHere = false; };
    }
    // A turning ring on a large button while its request is under way. The button is not disabled, because then it would
    // lose the focus and Enter would stop working.
    const waiting = (btn, on) => { btn.classList.toggle('hg-wait', on); btn.setAttribute('aria-busy', String(on)); };
    // "Copy" beside a text box
    function copyButton(btn, box) {
        btn.addEventListener('click', () => {
            const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1200); };
            box.focus(); box.select();
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(done, () => {});
            else if (document.execCommand('copy')) done();
        });
    }

    // ---------------------------------------------------------------- village map (zoom, drag, hover, click to pin)
    // Put mapHtml in a tab, then: const map = villageMap({ roles, describe(node), related(node) }); map.set(nodes, edges).
    //   roles:    { key: { label, color, shape: star | diamond | ring | dot, size } }, drawn in this order, last on top
    //   nodes:    [{ id, name, x, y, role }]
    //   edges:    [{ from, to (node ids), color, width, alpha, arrow }]
    //   related:  { nodes: Set of ids, edges: Set of edges } that stay bright while a village is pointed at
    //   describe: HTML shown at the pointer, and in the box under the map for a village that was clicked
    const mapHtml = '<div class="hg-mapbox"><canvas' + idAttr('map') + ' width="1000" height="680"></canvas><div class="hg-tip"' + idAttr('tip') +
        ' hidden></div></div>' +
        '<div class="hg-key"' + idAttr('key') + '></div><div class="hg-detail"' + idAttr('detail') + '></div>' +
        '<p class="hg-help">Point at a village to see what it does, click to keep it below. Scroll to zoom, drag to move, double-click to reset.</p>';
    function villageMap(opt) {
        const canvas = $('map'), tip = $('tip'), INK = '#2f1d08', PAPER = '#fff8ee';
        const order = Object.keys(opt.roles);
        let nodes = [], edges = [], byId = new Map(), zoom = 1, panX = 0, panY = 0, hoverId = null, pinnedId = null, view = null;
        const starPoints = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => {
            const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R;
            return [cx + d * Math.cos(a), cy + d * Math.sin(a)];
        });
        const icon = (role) => {
            const at = 'fill="' + role.color + '" stroke="' + INK + '" stroke-width=".8"';
            if (role.shape === 'star') return '<polygon points="' +
                starPoints(10, 10, 9, 4.2).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ') + '" ' + at + '/>';
            if (role.shape === 'diamond') return '<polygon points="10,2 18,10 10,18 2,10" ' + at + '/>';
            if (role.shape === 'ring') return '<circle cx="10" cy="10" r="5.5" fill="none" stroke="' + role.color + '" stroke-width="2.5"/>';
            return '<circle cx="10" cy="10" r="6" ' + at + '/>';
        };
        $('key').innerHTML = order.slice().reverse().map((k) => '<span><svg viewBox="0 0 20 20" aria-hidden="true">' + icon(opt.roles[k]) + '</svg>' +
            opt.roles[k].label + '</span>').join('');
        const focused = () => byId.get(hoverId != null ? hoverId : pinnedId);
        function detail() { const n = focused(); $('detail').innerHTML = n ? opt.describe(n) : 'Point at a village for details.'; }
        function draw() {
            const ctx = canvas.getContext && canvas.getContext('2d');
            if (!ctx || !nodes.length) return;
            const W = canvas.width, H = canvas.height, m = { t: 14, r: 14, b: 28, l: 44 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
            const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
            const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
            const scale = Math.min(pw / ((maxX - minX) * 1.1 + 4), ph / ((maxY - minY) * 1.1 + 4)) * zoom, vx = pw / scale, vy = ph / scale;
            const x0 = (minX + maxX) / 2 + panX - vx / 2, y0 = (minY + maxY) / 2 + panY - vy / 2;
            const P = (x, y) => [m.l + (x - x0) * scale, m.t + (y - y0) * scale];       // y grows southward, as in the game
            view = { P, scale };
            ctx.clearRect(0, 0, W, H); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
            // coordinate grid
            const rough = Math.max(vx, vy) / 8, mag = Math.pow(10, Math.floor(Math.log10(rough))), nm = rough / mag,
                step = Math.max(1, (nm < 1.5 ? 1 : nm < 3.5 ? 2 : nm < 7.5 ? 5 : 10) * mag);
            ctx.strokeStyle = '#e6dcc3'; ctx.lineWidth = 0.7; ctx.font = '12px Verdana, Arial, sans-serif'; ctx.fillStyle = '#7a5c4d';
            ctx.textAlign = 'center';
            for (let x = Math.ceil(x0 / step) * step; x <= x0 + vx; x += step) {
                const c = P(x, 0)[0]; ctx.beginPath(); ctx.moveTo(c, m.t); ctx.lineTo(c, H - m.b);
                ctx.stroke(); ctx.fillText(String(x), c, H - m.b + 17);
            }
            ctx.textAlign = 'right';
            for (let y = Math.ceil(y0 / step) * step; y <= y0 + vy; y += step) {
                const c = P(0, y)[1]; ctx.beginPath(); ctx.moveTo(m.l, c); ctx.lineTo(W - m.r, c);
                ctx.stroke(); ctx.fillText(String(y), m.l - 6, c + 4);
            }
            ctx.textAlign = 'left';
            const n0 = focused(), rel = n0 ? opt.related(n0) : null;
            ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, pw, ph); ctx.clip();
            for (const e of edges) {
                const f = byId.get(e.from), t = byId.get(e.to), a = P(f.x, f.y), b = P(t.x, t.y), on = rel && rel.edges.has(e);
                ctx.globalAlpha = rel ? (on ? 1 : 0.06) : e.alpha;
                ctx.strokeStyle = e.color; ctx.lineWidth = on ? 3.5 : e.width;
                ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
                if (!e.arrow && !on) continue;
                const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), px = a[0] + (b[0] - a[0]) * 0.6, py = a[1] + (b[1] - a[1]) * 0.6, sz = on ? 9 : 6;
                ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang));
                ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5));
                ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath();
                ctx.fillStyle = e.color; ctx.fill();
            }
            for (const n of nodes) {
                const role = opt.roles[n.role], [cx, cy] = P(n.x, n.y), s = role.size;
                ctx.globalAlpha = rel && !rel.nodes.has(n.id) ? 0.18 : 1;
                ctx.beginPath();
                if (role.shape === 'star') starPoints(cx, cy, s, s * 0.46).forEach((p) => ctx.lineTo(p[0], p[1]));
                else if (role.shape === 'diamond') [[cx, cy - s], [cx + s, cy], [cx, cy + s], [cx - s, cy]].forEach((p) => ctx.lineTo(p[0], p[1]));
                else ctx.arc(cx, cy, s, 0, 2 * Math.PI);
                ctx.closePath();
                ctx.fillStyle = role.shape === 'ring' ? PAPER : role.color; ctx.fill();
                ctx.strokeStyle = role.shape === 'ring' ? role.color : role.shape === 'star' ? INK : PAPER;
                ctx.lineWidth = role.shape === 'dot' ? 1 : 2; ctx.stroke();
                if (n.id === hoverId || n.id === pinnedId) {
                    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 2 * Math.PI);
                    ctx.strokeStyle = '#8e2a1b'; ctx.lineWidth = 2.5; ctx.stroke();
                }
            }
            ctx.globalAlpha = 1; ctx.font = 'bold 13px Verdana, Arial, sans-serif';
            for (const n of nodes) {
                const top = opt.roles[n.role].shape === 'star';
                if (!top && !(rel && rel.nodes.has(n.id))) continue;
                const [cx, cy] = P(n.x, n.y), ty = cy + (top ? -12 : 5);
                ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.strokeText(n.name, cx + 13, ty); ctx.fillStyle = INK;
                ctx.fillText(n.name, cx + 13, ty);
            }
            ctx.restore();
        }
        const place = (e) => {
            const r = canvas.getBoundingClientRect(), k = canvas.width / (r.width || 1);
            return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
        };
        const nearest = (e) => {
            if (!view) return null;
            const [mx, my] = place(e);
            let best = null, bd = 18;
            for (const n of nodes) { const [cx, cy] = view.P(n.x, n.y), d = Math.hypot(mx - cx, my - cy); if (d < bd) { bd = d; best = n; } }
            return best;
        };
        let drag = null;
        canvas.addEventListener('mousemove', (e) => {
            if (drag) return;
            const n = nearest(e), id = n ? n.id : null;
            if (id !== hoverId) { hoverId = id; draw(); detail(); }
            tip.hidden = !n;
            if (!n) return;
            const box = canvas.getBoundingClientRect();
            if (tip.dataset.of !== String(n.id)) { tip.dataset.of = n.id; tip.innerHTML = opt.describe(n); }
            // beside the pointer, on whichever side there is room, so that all of it can be read
            const x = e.clientX - box.left, y = e.clientY - box.top, w = tip.offsetWidth, h = tip.offsetHeight,
                bottom = $('map').closest('.hg-in').getBoundingClientRect().bottom - box.top;
            tip.style.left = Math.max(0, x + 16 + w <= box.width ? x + 16 : x - 16 - w) + 'px';
            tip.style.top = Math.max(0, y + 14 + h <= Math.min(box.height, bottom) ? y + 14 : y - 14 - h) + 'px';
        });
        canvas.addEventListener('mouseleave', () => { tip.hidden = true; if (hoverId != null) { hoverId = null; draw(); detail(); } });
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault(); zoom = Math.max(0.6, Math.min(20, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
            draw();
        }, { passive: false });
        canvas.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, panX, panY, moved: false }; });
        window.addEventListener('mousemove', (e) => {
            if (!drag || !view) return;
            if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
            if (!drag.moved) return;
            const k = canvas.width / (canvas.getBoundingClientRect().width || 1);
            panX = drag.panX - ((e.clientX - drag.x) * k) / view.scale; panY = drag.panY - ((e.clientY - drag.y) * k) / view.scale; draw();
        });
        window.addEventListener('mouseup', (e) => {
            if (!drag) return;
            const moved = drag.moved;
            drag = null;
            if (!moved && e.target === canvas) { const n = nearest(e); pinnedId = n && pinnedId !== n.id ? n.id : null; draw(); detail(); }
        });
        canvas.addEventListener('dblclick', () => { zoom = 1; panX = 0; panY = 0; draw(); });
        detail();
        return {
            set(newNodes, newEdges) {
                nodes = newNodes.slice().sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)); edges = newEdges;
                byId = new Map(nodes.map((n) => [n.id, n])); zoom = 1; panX = 0; panY = 0; hoverId = null; pinnedId = null; tip.hidden = true;
                delete tip.dataset.of;
                draw(); detail();
            },
        };
    }

    return { root, $, esc, fmt, idAttr, field, section, more, button, empty, stats, goPanel, table, rowsOf, markRow, build, showTab, show, stop,
        unstop, message, log, progress, onPress, waiting, copyButton, mapHtml, villageMap };
}
