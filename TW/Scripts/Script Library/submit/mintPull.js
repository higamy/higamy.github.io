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

    // ==================================================================== higamy UI kit
    // The window, tabs, fields, buttons, tables and village map that all higamy scripts share.
    // Nothing in this part talks to the game.
    function higamyUI(o) {
        // o: { id, name, version, needs (what the player must have), help: [[heading, html], ...], onClose }
        // Help is required: it becomes the last tab, and the Help button in the title bar opens it.
        if (!o.help || !o.help.length) throw new Error('higamyUI: every script needs help text');

        // The higamy logo (72 x 72 WebP). It is written into the code so that nothing is loaded from another site.
        const LOGO = 'data:image/webp;base64,UklGRnAFAABXRUJQVlA4IGQFAADwFwCdASpIAEgAPmEokEUkIqGXrAXYQAYEswBmviGG3klXhuqh44VO238y/nGdEB1QG83T7vnx9Ze2+Vbjo7ys1xXMhb+qvoL+ovYHPqQZCBrHLLHun+utXvmaCK6CZKUHKZ/jT8KkRTLJvO5VXRRnFuehRePyqiP55WrmTpztmeZkYuBcMsydaTl7MfOt4J1VFQWQZ4KGeiBlbzfb41eqERyb3O2k9KgZsZqtmh41DeSkrtehxgNaPWKZkNg1soVrz8qxHZIAAAD+/ZyS54SGCJ+UnyuSe8hw3CvxGZ/ELmidoVIT1QjnJQPqeph4r2qqx3+rQPlw+vpyTnPNFqu1aVtvv7+PpBLRCz4gKlhHr442RXaD1keCPcpzYopGivHVY2UbLXuVItO8o0JvfisqhevYxO5wrpgLwG6rgahCHxPWBl5r2cn+sbovUD1V2vfmJUvr8OqQv/VGVpxR9kAzNxr8+oCzRMOK319rqSP6vIyAnN+bxtqRV6Fe1TRym03xpoajV+K1NRkulwyzd7byYPvlc0wT/Tlhtwuzhgyb3zKRHGpv4TiDM0XcKr5O9Zy5HSuDGFQFhjh2mlgSO6CpdVevun+DGqLEZHrsN94pJhgJqLmH0LCRpvh9OhgA4Wnw9bs74yNM0I87D3QfrcWJLh83l1X3Zn3Vv5f+dFACet8Ar8CDV7o4Vqc6Kk26X3UCbZiCKgpsluMk+CNpZBPcqT/ucmcGh9NmsvGSVzayBb/CPXf8v8lmWQBaJsatFSWZ74exWvx3e/j6uEq71d+6y1psMakjAop6iTQJbJYlxn0wPQio5Z4AbVbq+zjN6QstYgWNPIBABSiJpehlGPqNOoBztgNoGOoK2Gpr0/Vq5BylnfkTTf7lu8o9qaWEKUqaoncQrbjfTwEJCHxqj9oi08E8yr7k0NIZKxPra21+ERxHmqloqpGnRCcEfEVxDJLd186D4F9Gng8JHL17HtL6sS3+O+GuBHjIqtOB9H4Z7oqFg16uZnLg95v/xD/2V2mu2/og+1+fl/OaTHD1/9LMiUmSahKJNc3Km3d7jj4rRvOVteX4/7MWK1z5yU0GLawST6/Jr/CYzHCYskxqGNl1m/jjGe2wU1w971AmUXygb2dDYcOliHwBQLGgfJrWfcn9C8Us7rxlCEJTgwS61mEfzZEzIdUS5x0+zn1Joif1FLpAO61gxBAvDYL3nxefm5In1tXbWU8my3qfZKnQTA8FwDi48fSMpO7Vhnz7pSvTJTOaFLzMXonxZbwo9GE0dgQRy6pGdomIfmmgdZR2m7FOvb773YfhojQrN4vgE8tsWnUP/ZBV7Gt7yo6tXUEWfEDiWGnXflbBwHwj/8cP36VU89HBWFEX7r413s1lJD31lVf1YdtE7uveCvPOe0cCyOXHp/+C49LufNcbv/t8C9aO4bjEqWjH1pqGLa+BE5yB62VufF82e9mofX7r78BjOLz2aci+fKRkV25H9aOcXSjZiTraKUvyT9GNtMzxlZ6DIeQKNcmG1SzmHrkHd9z7ZWugDLNb/Z3r6MNh5A8Z2rLRkpC1p+nsVnjEAPbT/jVFUAMBtidlz+9xEwoVGw42ZkHkkoxfNQatyzTat6RWRVMxObXm1ObJfedKLR6eHd4zaIEx7exixNwGSoWpjueMazQfG0sQsj3zCrE6+56UoZ3/pAPelGUc6j1mV/6l7ypFXBfmPVuopTc+i6LlEH8XJCFccM/sA8onslnq1DQmo1jUKOCRwvXpoP2vQLSCHhtH0xdEyzV18L61WQPS23PwITKmT+DDQ5oaEj8q13usKXsuQxi60Bl6Po0uzSv8YelGfwAAAAA=';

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
    // ==================================================================== higamy game kit
    // Requests to the game and reading its pages, shared by all higamy scripts that need your villages.
    //   - Requests go out one at a time, at least 250 ms after the previous one has finished.
    //   - Nothing is requested unless the player runs the script or presses a button.
    //   - If anything goes wrong, everything stops. Nothing is tried again by itself. A script stays stopped until the page is
    //     refreshed, unless it has a button with which the player can start again (`retry`, the text that names that button).
    function higamyGame(ui, scriptKey, retry) {
        const GAP_MS = 250;             // pause between requests; the game rejects requests closer together than 200 ms
        const ANSWER_MS = 20000;        // something sent to the game that gets no answer in this time counts as failed
        const PAGE_MS = 45000;          // the same for reading a page, because a list of many villages can take long
        const CACHE_HOURS = 12;         // how long mine levels are remembered
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const toDoc = (html) => new DOMParser().parseFromString(html, 'text/html');
        const toInt = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;

        // Fails if a promise takes longer than `ms`, so that a request without an answer cannot block everything after it
        const within = (ms, promise) => new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('no answer within ' + ms / 1000 + ' seconds')), ms);
            promise.then((x) => { clearTimeout(timer); resolve(x); }, (e) => { clearTimeout(timer); reject(e); });
        });

        // ---------------------------------------------------------------- remembered settings (this browser only)
        // Kept per world and player, so another account played in the same browser has its own.
        const store = 'higamy_' + (game_data.world || 'world') + '_' + ((game_data.player && game_data.player.id) || 0) + '_';
        const load = (key) => { try { return JSON.parse(localStorage.getItem(store + key) || 'null'); } catch (e) { return null; } };
        const save = (key, value) => { try {
            localStorage.setItem(store + key, JSON.stringify(value));
        } catch (e) { /* storage is full or off: nothing is remembered */ } };
        // A remembered list. Anything else (from another version, say) counts as nothing remembered.
        const loadList = (key) => { const x = load(key); return Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []; };
        const recent = (c) => (c && Date.now() - c.at < CACHE_HOURS * 3600 * 1000 ? c : null);

        // Is a paid feature active? Only a clear "no" from the game counts as no.
        const hasFeature = (name) => { const f = game_data.features && game_data.features[name]; return !f || f.active !== false; };

        // ---------------------------------------------------------------- requests
        // One queue for the whole page, so two higamy scripts that are open together also take turns.
        const queue = window.__dlvRequestQueue || (window.__dlvRequestQueue = { last: 0, tail: Promise.resolve() });
        let closed = false;             // the window was closed: nothing further is sent for it
        let busy = false, changed = () => {};
        // A failure in one script stops all of them. queue.halted holds the reason, and `stuck` the reason if it was this one.
        let stuck = null, stopShown = false;
        const stopReason = () => stuck || queue.halted || null;
        const watching = queue.watching || (queue.watching = []), tellAll = () => watching.forEach((f) => f());
        function showStop() {
            const why = stopReason();
            if (why) ui.stop('Stopped', why + ' ' + (retry ? retry() : 'Nothing more will be sent. Refresh the page and run the script again.'));
            else if (stopShown) ui.unstop();
            stopShown = !!why;
            changed();
        }
        watching.push(showStop);
        const stopError = () => { const e = new Error(stopReason()); e.halt = true; return e; };
        function halt(reason) {
            stuck = stuck || reason;
            queue.halted = queue.halted || reason;
            tellAll();
            return stopError();
        }
        // The player wants to go on after a stop. Another script that failed itself stays stopped.
        function resume() {
            if (busy) return false;
            stuck = queue.halted = null;
            tellAll();
            return true;
        }
        function inTurn(run) {
            const result = queue.tail.then(async () => {
                if (stopReason()) throw stopError();
                for (let wait; (wait = queue.last + GAP_MS - Date.now()) > 0;) await sleep(wait);
                if (stopReason()) throw stopError();
                if (closed) { const c = new Error('Stopped because the window was closed.'); c.closed = true; throw c; }
                try { return await run(); } finally { queue.last = Date.now(); }
            });
            queue.tail = result.catch(() => {});
            return result;
        }
        // One player action from start to end. While it runs, other presses are ignored. `sending` is true for actions that
        // change something in the game: then even an unexpected error stops everything.
        async function action(work, sending) {
            if (stopReason()) { showStop(); return; }       // possibly stopped by another higamy script on this page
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
        const wrongPage = (doing) => halt('The game sent a different page than expected while ' + doing +
            '. You may be logged out, or the game may be waiting for you to confirm something.');
        function request(url, doing, options) {
            return inTurn(async () => {
                let res, text;
                try {
                    const load = async () => {
                        res = await fetch(url, Object.assign({ credentials: 'include' }, options || {}));
                        text = res.type === 'opaqueredirect' ? '' : await res.text();
                    };
                    await within(options ? ANSWER_MS : PAGE_MS, load());
                } catch (e) {
                    throw halt('A request failed while ' + doing + ' (' + ((e && e.message) || e) + ').');
                }
                if (res.type !== 'opaqueredirect' && !res.ok) throw halt('The game answered with an error (HTTP ' + res.status + ') while ' + doing +
                    '.');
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
                    const refused = (err) => {
                        const why = typeof err === 'string' ? err : err && (err.error || err.message);
                        return new Error('the game refused it' + (why ? ': "' + why + '"' : ''));
                    };
                    answer = await within(ANSWER_MS, new Promise((resolve, reject) => {
                        TribalWars.post('market', { village: targetId, ajaxaction: 'call', h: game_data.csrf }, data, resolve,
                            (err) => reject(refused(err)));
                    }));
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
                const label = row.querySelector('.quickedit-vn'), nameEl = row.querySelector('.quickedit-label'),
                    market = row.querySelector("a[href*='screen=market']");
                if (!label || !nameEl) continue;
                const text = nameEl.textContent.trim(), m = [...text.matchAll(/(\d{1,3})\|(\d{1,3})/g)].pop();
                if (!m) continue;
                // Bonus villages: the icon's class says what kind, in every language, and its title how much ("100% higher
                // clay production"). 1, 2, 3 = wood, clay, iron; 8 = all three; 9 = storage and merchants.
                const icon = row.querySelector('.bonus_icon'), kind = icon ? +(/bonus_icon_(\d+)/.exec(icon.className) || [])[1] : 0;
                const percent = icon ? +(/(\d+)\s*%/.exec(icon.getAttribute('title')) || [])[1] || 0 : 0;
                // A village can hold less than nothing ("-738" clay, seen in the game). That is nothing to send, and not 738.
                const held = (type) => {
                    const el = row.cells[3] && row.cells[3].querySelector('.' + type), text = el ? el.textContent.trim() : '';
                    return /^[-\u2212]/.test(text) ? 0 : toInt(text);
                };
                const merchants = market ? market.textContent.split('/') : ['0', '0'];
                villages.push({
                    id: toInt(label.getAttribute('data-id')), name: text.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*\D{0,3}\d+\s*$/, ''), x: +m[1], y: +m[2],
                    capacity: toInt(row.cells[4] ? row.cells[4].textContent : 0), home: toInt(merchants[0]), merchants: toInt(merchants[1]),
                    stock: [held('wood'), held('stone'), held('iron')], storageBonus: kind === 9,
                    prodBonus: [1, 2, 3].map((r) => (kind === r || kind === 8 ? percent / 100 : 0)),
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
        // The other pages of a list that the game split into pages. None if it shows everything: then the selected entry
        // beside the page links is "all" (in any language) and not a number.
        function otherPages(doc) {
            const links = [...doc.querySelectorAll('.paged-nav-item')], number = (el) => +(/\d+/.exec(el.textContent) || [0])[0];
            if (!links.length) return [];
            const selected = links[0].parentElement.querySelector('strong'), here = selected ? number(selected) : 1;
            return here ? Array.from({ length: Math.max(here, ...links.map(number)) }, (_, i) => i).filter((p) => p !== here - 1) : [];
        }
        // All villages of a group ('0' = all). One request; if the game splits the list into pages anyway, the others are
        // read too. A list that is too short is an error, never a result.
        async function readVillages(group, label) {
            const doing = 'reading ' + label, doc = await readOverview('prod', group, -1, '#production_table', doing);
            const got = parseProduction(doc), byId = new Map(got.villages.map((v) => [v.id, v]));
            if (got.expected != null && byId.size < got.expected) {
                for (const p of otherPages(doc)) parseProduction(await readOverview('prod', group, p, '#production_table',
                    doing)).villages.forEach((v) => byId.set(v.id, v));
                if (byId.size < got.expected) throw halt('Only ' + byId.size + ' of ' + got.expected + ' villages came back while ' + doing + '.');
            }
            return { villages: [...byId.values()], groups: parseGroups(doc) };
        }
        const knownWorld = () => { const w = load('world'); return w && w.speed > 0 && w.baseProd > 0 && w.minutesPerField > 0 ? w : null; };
        // World speed and base mine production. Asked for once per world, then remembered.
        async function readWorld() {
            const known = knownWorld();
            if (known) return known;
            const { text } = await request('/interface.php?func=get_config', 'reading the world settings');
            if (!/<config[\s>]/.test(text)) throw wrongPage('reading the world settings');
            const num = (tag) => { const m = text.match(new RegExp('<' + tag + '>\\s*([\\d.]+)\\s*</' + tag + '>')); return m ? +m[1] : null; };
            const speed = num('speed') || 1;
            // merchants: 6 minutes per field at speed 1
            const world = { speed, baseProd: num('base_production') || 30, minutesPerField: Math.round((6 / speed) * 1000) / 1000 };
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
                const levels = ['wood', 'stone', 'iron'].map((b) => {
                    const cell = row.querySelector('td.b_' + b), m = cell && /\d+/.exec(cell.textContent);
                    return m && +m[0] <= 30 ? +m[0] : null;
                });
                if (levels.every((x) => x != null)) out.set(toInt(label.getAttribute('data-id')), levels);
            }
            return out;
        }
        async function readMines(neededIds) {
            const known = recent(load('mines'));
            if (known && known.levels && neededIds.every((id) => Array.isArray(known.levels[id]))) return new Map(Object.keys(known.levels).map((id) => [+
                id, known.levels[id]]));
            const doing = 'reading the mine levels', doc = await readOverview('buildings', '0', -1, '#buildings_table', doing), mines = parseMines(doc);
            for (const p of otherPages(doc)) parseMines(await readOverview('buildings', '0', p, '#buildings_table', doing)).forEach((v,
                k) => mines.set(k, v));
            neededIds.forEach((id) => { if (!mines.has(id)) mines.set(id, [30, 30, 30]); });
            save('mines', { at: Date.now(), levels: Object.fromEntries(mines) });
            return mines;
        }
        // Wood, clay and iron per hour: mine levels, world speed, your account's bonus (in %) and bonus villages
        const production = (v, mines, world, bonusPct) => (mines.get(v.id) ||
            [30, 30, 30]).map((level, r) => mineRate(level, world) * (1 + bonusPct / 100 + (v.prodBonus ? v.prodBonus[r] : 0)));

        // ---------------------------------------------------------------- mint villages and the groups that send to them
        // The same block of settings in every script, remembered for all of them together. The village and group names come
        // from the last time they were read, until readFirst() has read them again.
        const mintsHtml = '<p class="hg-help" ' + ui.idAttr('mhelp') +
            '>Choose each village where you mint coins, and the group of villages that send to it. A village in more than one group sends to the nearest mint.</p>' +
            '<div class="hg-scroll" style="margin:6px 0" ' + ui.idAttr('mbox') +
                '><table class="hg-list"><thead><tr><th>Mint village</th><th>Group that sends to it</th><th></th></tr></thead><tbody' +
                ui.idAttr('mints') + '></tbody></table></div>' +
            '<div class="hg-line">' + ui.button('madd', 'Add a mint') + '<span' + ui.idAttr('mknown') + '></span></div>';
        function mintSettings(onRead) {
            const $ = ui.$, esc = ui.esc;
            let known = load('villages'), read = false;
            if (!known || !Array.isArray(known.villages) || !Array.isArray(known.groups) ||
                !known.villages.concat(known.groups).every((x) => x && x.id != null && x.name != null)) known = null;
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
                tr.innerHTML = '<td><select class="hg-mint" aria-label="Mint village">' + option('', 'Choose the mint village', !mint) +
                    known.villages.map((v) => option(v.id, v.name + ' (' + v.x + '|' + v.y + ')', String(v.id) === String(mint))).join('') +
                    '</select></td>' +
                    '<td><select class="hg-group" aria-label="Group that sends to it">' + option('', 'Choose the group', !group) +
                        known.groups.map((g) => option(g.id, g.id === '0' ? 'All villages' : g.name, String(g.id) === String(group))).join('') +
                        '</select></td>' +
                    '<td><button type="button" class="hg-btn" title="Remove this mint" aria-label="Remove this mint">&times;</button></td>';
                tr.querySelector('button').addEventListener('click', () => { tr.remove(); remember(); });
                tr.querySelector('.hg-mint').addEventListener('change', (e) => {
                    const g = tr.querySelector('.hg-group'), v = known.villages.find((x) => String(x.id) === e.target.value);
                    if (v && !g.value) g.value = guessGroup(v.name);
                });
                $('mints').appendChild(tr);
            }
            const rows = () => [...$('mints').rows].map((tr) => ({ mint: tr.querySelector('.hg-mint').value, group: tr.querySelector('.hg-group').value }));
            const remember = () => save('mints', rows());
            function show() {
                const chosen = $('mints').rows.length ? rows() : loadList('mints');
                $('mints').textContent = '';
                $('mbox').hidden = $('madd').hidden = !known;
                $('mknown').textContent = known ? known.villages.length + ' villages, ' + (known.groups.length - 1) + ' groups' : '';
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
            async function readList() {
                const world = await readWorld(), all = await readVillages('0', 'your village list');
                await restoreGroup();
                const before = JSON.stringify(known && [known.villages, known.groups]);
                known = { at: Date.now(), groups: all.groups,
                    villages: all.villages.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, prodBonus: v.prodBonus })).sort((a,
                    b) => a.name.localeCompare(b.name)) };
                if (!known.groups.some((g) => g.id === '0')) known.groups.unshift({ id: '0', name: 'all' });
                save('villages', known);
                if (JSON.stringify([known.villages, known.groups]) !== before) show();      // else leave the player's choices alone
                onRead(world);
                read = true;
            }
            // Running a script reads the villages and groups, so that the mints can be chosen. If the window was closed or
            // something failed before that was finished, call it again.
            const readFirst = () => (read ? null : action(async () => { ui.message('Reading your villages\u2026'); await readList(); ui.message(''); }));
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
                    (await readVillages('0', 'the mint villages')).villages.forEach((v) => {
                        if (list.some((r) => +r.mint === v.id)) byId.set(v.id, v);
                    });
                }
                const mints = list.map((r) => byId.get(+r.mint)), senders = [];
                if (mints.some((m) => !m)) await fail('A mint village was not found. Refresh the page and run the script again.');
                for (const v of byId.values()) {
                    if (mints.includes(v)) continue;
                    let mint = -1, nearest = Infinity;
                    list.forEach((r, k) => {
                        const d = Math.hypot(v.x - mints[k].x, v.y - mints[k].y);
                        if (members.get(r.group).has(v.id) && d < nearest) { nearest = d; mint = k; }
                    });
                    if (mint >= 0) senders.push(Object.assign({}, v, { mint }));
                }
                const idle = mints.find((m, k) => !senders.some((v) => v.mint === k));
                if (idle) await fail('No village sends to ' + idle.name + '. Check its group, or remove this mint.');
                return { mints, senders };
            }
            return {
                ready: () => read,              // the villages have been read since the script was run
                readFirst, readNow,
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
            const row = villages.find((v) => v.id === here.id),
                pct = Math.round(((here.wood_prod * 3600) / mineRate(level, world) - 1 - (row && row.prodBonus ? row.prodBonus[0] : 0)) * 100);
            return pct >= 0 && pct <= 300 ? pct : null;
        }

        return {
            load: (k) => load(scriptKey + '_' + k), loadList: (k) => loadList(scriptKey + '_' + k), save: (k, v) => save(scriptKey + '_' + k, v),
                knownWorld, hasFeature,
            halt, wrongPage, request, requestResources, canRequestResources, toDoc, toInt,
            stopped: () => !!stopReason(), showStop, resume, onChange: (f) => { changed = f; }, action, setClosed: (c) => { closed = c; },
            useGroup: (g) => { selected = String(g); }, readOverview, otherPages, restoreGroup, readVillages, readWorld, readMines, production,
                seenBonus, mintsHtml, mintSettings,
        };
    }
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
     * Every send is in coin ratio.
     */
    const COIN_COST = [28000, 30000, 25000];        // wood, clay, iron for one coin; only the proportion between them matters
    const RES = [0, 1, 2];
    const total3 = (a) => a[0] + a[1] + a[2];
    const fieldsBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    // Every send is in coin ratio and fills whole merchants, so the planners count in merchants: `k` merchants carry this
    const coinLoad = (k) => {
        const all = total3(COIN_COST), wood = Math.floor((k * 1000 * COIN_COST[0]) / all), clay = Math.floor((k * 1000 * COIN_COST[1]) / all);
        return [wood, clay, k * 1000 - wood - clay];
    };
    // ... and this many merchants can be filled in coin ratio from these amounts (or fit into this much room)
    function loadsIn(amounts) {
        let k = Math.max(0, Math.floor((Math.min(...RES.map((r) => amounts[r] / COIN_COST[r])) * total3(COIN_COST)) / 1000));
        while (k > 0 && coinLoad(k).some((x, r) => x > amounts[r])) k--;
        return k;
    }

    // The start of every plan: distances, what each village can give away, and its merchants
    function planVillages(villages, mints, keepPct) {
        const V = villages.map((v, idx) => Object.assign({}, v, {
            idx,
            dm: v.isMint ? 0 : fieldsBetween(v, mints[v.mint]),
            incoming: v.incoming || [0, 0, 0],
            prodBy: v.prodBy || [0, 0, 0],
            avail: RES.map((r) => (v.isMint ? 0 : Math.max(0, v.stock[r] - Math.ceil((keepPct / 100) * v.cap)))),
            merLeft: v.isMint ? 0 : v.home,             // merchants at home that have nothing to do yet
            sent: [0, 0, 0], got: [0, 0, 0], role: '',
        }));
        V.forEach((v) => { v.avail0 = v.avail.slice(); });
        return V;
    }
    // Room for more in a village that may be filled to `target` %: counts what it holds, what is on its way and `hours` of mine output
    const roomIn = (v, target, hours) =>
        RES.map((r) => Math.max(0, Math.floor((target / 100) * v.cap - v.stock[r] - v.incoming[r] - v.got[r] - v.prodBy[r] * hours)));
    // Why a village cannot send anything at all, whatever the plan (null if it can)
    function cannotSend(v, keepPct) {
        if (!(v.merchants > 0)) return 'it has no merchants.';
        if (!(v.home > 0)) return v.merchants === 1 ? 'its merchant is out.' : 'all its ' + v.merchants + ' merchants are out.';
        if (total3(v.stock) < 1) return 'it holds no resources.';
        if (loadsIn(v.avail0) > 0) return null;
        if (keepPct > 0 && loadsIn(v.stock) > 0) return 'it holds hardly more than the ' + keepPct + '% it keeps.';
        const short = ['wood', 'clay', 'iron'].filter((name, r) => v.avail0[r] < coinLoad(1)[r]);
        return short.length > 2 ? 'what it can spare is less than one merchant carries.'
            : 'it has too little ' + short.join(' and ') + ' to send anything in coin ratio.';
    }
    // The end of every plan: the list of sends, biggest first, and what it adds up to
    function finishPlan(V, sends, minutesPerField, extra) {
        V.forEach((v) => { v.role = total3(v.sent) > 0 ? (total3(v.got) > 0 ? 'both' : 'sender') : total3(v.got) > 0 ? 'receiver' : ''; });
        const list = [...sends.values()].map((e) => ({
            from: e.from, to: e.to, wood: e.res[0], clay: e.res[1], iron: e.res[2], total: total3(e.res), merchants: total3(e.res) / 1000,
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
        return (s, t, k) => {
            const x = coinLoad(k);
            const key = s.idx + '>' + t.idx;
            if (!sends.has(key)) sends.set(key, { from: s, to: t, res: [0, 0, 0], hop: fieldsBetween(s, t) });
            const e = sends.get(key);
            RES.forEach((r) => { e.res[r] += x[r]; s.avail[r] -= x[r]; s.sent[r] += x[r]; t.got[r] += x[r]; });
            s.merLeft -= k;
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
        const V = planVillages(villages, mints, o.keep), sends = new Map(), send = sendRecorder(sends);
        // How much each village can give and take, in merchants. Done again after a wave is planned, because sharing a load
        // between two receivers is rounded, and that can leave one merchant over.
        const measure = () => {
            for (const v of V) {
                v.gives = Math.min(v.merLeft, loadsIn(v.avail));
                v.takes = loadsIn(roomIn(v, o.target, o.hours));
            }
        };
        measure();
        V.forEach((v) => { v.hadRoom = v.takes > 0; });
        for (let k = 0; k < mints.length; k++) {
            const group = V.filter((v) => v.mint === k);
            while (pairUp(group, o, send)) measure();
        }
        for (const v of V) {
            if (v.isMint || total3(v.sent) > 0) continue;
            const nearer = V.filter((t) => t.mint === v.mint && v.dm - t.dm >= o.minSave);
            v.why = cannotSend(v, o.keep) ||
                (!nearer.length ? 'it is only ' + v.dm.toFixed(1) + ' fields from its mint, and a send must bring resources at least ' + o.minSave +
                    ' fields nearer.'
                    : !nearer.some((t) => t.hadRoom) ? 'the villages nearer the mint have no room for a load in coin ratio: they are filled up to ' +
                        o.target + '%, counting what is on its way and what their mines add.'
                    : 'other villages fill the room nearer the mint in this wave. The furthest ones go first.');
        }
        return finishPlan(V, sends, o.mpf);
    }
    // Plans sends between the villages of one mint. Returns if there were any.
    function pairUp(group, o, send) {
        // 1. How much each village gives or takes: the furthest senders against the nearest room
        const senders = group.filter((v) => v.gives > 0).sort((a, b) => b.dm - a.dm);
        const receivers = group.filter((v) => v.takes > 0).sort((a, b) => a.dm - b.dm);
        const give = new Map(), take = new Map(), add = (m, v, q) => m.set(v, (m.get(v) || 0) + q);
        for (let i = 0, j = 0; i < senders.length && j < receivers.length;) {
            const s = senders[i], t = receivers[j];
            if (s === t || s.dm - t.dm < o.minSave) break;
            const q = Math.min(s.gives - (give.get(s) || 0), t.takes - (take.get(t) || 0));
            add(give, s, q); add(take, t, q);
            if (give.get(s) >= s.gives) i++;
            if (take.get(t) >= t.takes) j++;
        }
        // 2. Who sends to whom: the senders with the fewest possible receivers first (nearest the mint), each to
        //    the receivers nearest to it
        let any = false;
        for (const s of [...give.keys()].sort((a, b) => a.dm - b.dm)) {
            const options = [...take.keys()].filter((t) => take.get(t) > 0 && s.dm - t.dm >= o.minSave)
                .sort((a, b) => fieldsBetween(s, a) - fieldsBetween(s, b));
            for (const t of options) {
                const q = Math.min(give.get(s), take.get(t), loadsIn(s.avail), loadsIn(roomIn(t, o.target, o.hours)));
                if (q <= 0) continue;
                send(s, t, q);
                any = true;
                add(give, s, -q); add(take, t, -q);
                if (give.get(s) <= 0) break;
            }
        }
        return any;
    }

    /*
     * MINTING NOW: every village sends what its merchants at home can carry to its mint village, if it arrives before the
     * flag booster ends. The mint turns what arrives into coins, so there is no limit for the mint villages.
     * With `relay`, villages whose own merchants cannot keep up may first send to a village on the way (see planRelays).
     *
     * opt: minutesLeft - minutes until the flag booster ends (Infinity if there is no end)
     *      keep        - % of its warehouse a sending village keeps
     *      mpf         - merchant minutes per field
     *      relay       - also send to intermediate villages
     *      every       - (relay) minutes between two runs of the script
     *      target      - (relay) % of its warehouse an intermediate village may be filled to
     */
    function planMintNow(villages, mints, opt) {
        const o = Object.assign({ minutesLeft: Infinity, keep: 0, mpf: 3, relay: false, every: 30, target: 80 }, opt || {});
        const V = planVillages(villages, mints, o.keep), sends = new Map(), send = sendRecorder(sends);
        let tooLate = 0;
        for (let k = 0; k < mints.length; k++) {
            const mint = V.find((v) => v.isMint && v.mint === k), group = V.filter((v) => v.mint === k && !v.isMint);
            if (!mint) continue;
            if (o.relay) planRelays(group, o).forEach((e) => send(e.s, e.t, e.q));
            for (const s of group) {                                // everything else goes straight to the mint
                const has = loadsIn(s.avail), q = Math.min(has, s.merLeft);
                if (s.dm * o.mpf > o.minutesLeft) tooLate += has * 1000;
                else if (q > 0) send(s, mint, q);
            }
        }
        for (const v of V) {
            if (v.isMint || total3(v.sent) > 0) continue;
            v.why = cannotSend(v, o.keep) || 'its merchants need ' + Math.ceil(v.dm * o.mpf) + ' minutes to the mint, and the flag booster ends in ' +
                Math.floor(o.minutesLeft) + '.';
        }
        const through = [...sends.values()].filter((e) => !e.to.isMint);
        return finishPlan(V, sends, o.mpf, { tooLate, relays: new Set(through.map((e) => e.to)).size,
            relayed: through.reduce((a, e) => a + total3(e.res), 0) });
    }

    /*
     * Which villages send to an intermediate village in this run, and how much: [{ s, t, q (merchants) }].
     *
     * Merchants that come back wait until the player runs the script again. So a trip costs a whole number of runs: at 3
     * minutes per field and a run every 60 minutes, a village 12 fields away is back after 72 minutes and can send again
     * after 120. To a village 6 fields nearer it could send every 60 minutes, twice as much. That is worth doing if the village
     * itself has more than its merchants can bring to the mint, and the intermediate one has merchants to spare. How often the
     * script is run decides both, and if that is seldom enough, there is nothing to gain and nobody sends to a village in between.
     *
     * An intermediate village is never filled above `target`, counting what it holds, everything on its way, and what its mines
     * make until the last of it is there. What it will send away is not counted, so nothing overflows if the script is run late.
     */
    const RELAY = {
        ahead: 150,         // minutes to plan ahead, or 3 times the way to the mint of a far village if that is longer
        minSave: 2,         // an intermediate village is at least this many fields nearer the mint
        detour: 1.15,       // and the way through it at most this much longer than the straight one
        spare: 0.5,         // count on half of its spare merchants, because resources the player adds later need some too
        worthIt: 0.8,       // it must get at least this part of what its merchants carry, or it is not worth a request
    };
    function planRelays(group, o) {
        const runsFor = (minutes) => Math.max(1, Math.ceil((2 * minutes) / o.every - 1e-9)) * o.every;      // out, back, and wait for the next run
        const ways = group.map((v) => v.dm * o.mpf).sort((a, b) => a - b);
        const until = Math.min(o.minutesLeft, Math.max(RELAY.ahead, 3 * (ways[Math.floor(0.9 * ways.length)] || 0)));
        const info = new Map(group.map((v) => {
            const oneWay = v.dm * o.mpf, time = until - oneWay, cost = runsFor(oneWay);     // cost: minutes one merchant needs for one trip
            const now = loadsIn(v.avail), perHour = loadsIn(v.prodBy.map((a) => a * 1000)) / 1000;
            const later = loadsIn(v.incoming) + (perHour * Math.max(0, time)) / 60;
            const can = time < 0 ? 0 : v.home + Math.floor(time / cost) * v.merchants;      // loads its merchants can bring to the mint in time
            // From the next run on, when the first resources sent to it are there: what its merchants can take, less its own
            const trips = time < o.every ? 0 : Math.floor((time - o.every) / cost) + 1;
            const spare = Math.max(0, trips * v.merchants - Math.max(0, now - v.home) - later) * RELAY.spare;
            return [v, { oneWay, cost, can, load: now + later, spare }];
        }));
        const pairs = [], lastArrival = new Map();
        for (const s of group) {
            const a = info.get(s);
            for (const t of group) {
                const b = info.get(t), hop = fieldsBetween(s, t), cost = runsFor(hop * o.mpf);
                if (t === s || s.dm - t.dm < RELAY.minSave || hop + t.dm > RELAY.detour * s.dm) continue;
                lastArrival.set(t, Math.max(hop * o.mpf, lastArrival.get(t) || 0));
                if (a.load <= a.can || s.merLeft < 1 || b.spare < 1 || hop * o.mpf + o.every + b.oneWay > until) continue;
                if (a.can > 0 && cost >= a.cost) continue;          // no faster than going to the mint
                // the merchant time it saves here, for the merchant time it takes there
                pairs.push({ s, t, cost, way: hop + t.dm, score: (a.can > 0 ? 1 - cost / a.cost : 1) / b.cost });
            }
        }
        pairs.sort((a, b) => b.score - a.score || a.way - b.way);
        const leaveOut = new Set();
        for (;;) {
            const state = new Map(group.map((v) => [v, { need: null, merchants: v.merLeft, spare: info.get(v).spare, avail: v.avail.slice(),
                room: roomIn(v, o.target, (lastArrival.get(v) || 0) / 60), got: 0 }]));
            const list = [];
            for (const { s, t, cost } of pairs) {
                if (leaveOut.has(t)) continue;
                const a = info.get(s), from = state.get(s), to = state.get(t);
                // As much as has to go to intermediate villages, so that the merchants can take the rest to the mint in time
                if (from.need == null) from.need = a.can > 0 ? (a.cost * (a.load - a.can)) / (a.cost - cost) : a.load;
                const q = Math.floor(Math.min(from.need, from.merchants, to.spare, loadsIn(from.avail), loadsIn(to.room)));
                if (q < 1) continue;
                const x = coinLoad(q);
                RES.forEach((r) => { from.avail[r] -= x[r]; to.room[r] -= x[r]; });
                from.need -= q; from.merchants -= q; to.spare -= q; to.got += q;
                list.push({ s, t, q });
            }
            // Villages that would get too little are left out, the smallest half first, and the others are planned again
            const few = group.filter((t) => state.get(t).got > 0 && state.get(t).got < RELAY.worthIt * t.merchants)
                .sort((a, b) => state.get(a).got - state.get(b).got);
            if (!few.length) return list;
            few.slice(0, Math.ceil(few.length / 2)).forEach((t) => leaveOut.add(t));
        }
    }
    // ==================================================================== drawing the plan on the game's own map
    // Only on the map screen. Whenever the game draws a piece of the map, a see-through canvas is laid on it and the plan
    // is drawn there. It sends nothing.
    /*
     * How the canvases are laid on the map follows Map SDK by Thomas "Sass" Ameye, used under the MIT License:
     *
     * Copyright 2022 Thomas "Sass" Ameye
     *
     * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
     * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
     * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
     * to permit persons to whom the Software is furnished to do so, subject to the following conditions:
     *
     * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
     * the Software.
     *
     * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
     * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
     * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
     * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
     * IN THE SOFTWARE.
     */
    const gameMap = {
        lines: [], labels: [], hooked: false, sectors: new Map(),
        here: () => typeof TWMap !== 'undefined' && !!TWMap && !!TWMap.mapHandler && !!TWMap.map && typeof TWMap.map.pixelByCoord === 'function' &&
            typeof TWMap.reload === 'function',
        // Draws lines and labels. The first time, the map is redrawn once so that the visible pieces get a canvas.
        show(lines, labels) {
            this.lines = lines; this.labels = labels;
            if (this.hooked) return this.redraw();
            const handler = TWMap.mapHandler, before = handler.spawnSector, self = this;
            handler.spawnSector = function (data, sector) {
                before.call(handler, data, sector);
                try { self.drawSector(sector); self.drawMinimap(); } catch (e) { /* never break the game's own map */ }
            };
            this.hooked = true;
            TWMap.reload();
        },
        clear() { this.lines = []; this.labels = []; if (this.hooked) this.redraw(); },
        redraw() {
            for (const [id, s] of this.sectors) {
                if (!document.getElementById(id)) { this.sectors.delete(id); continue; }
                if (s.mini) this.drawMini(s.sector, id.replace('hgmp_mini_', '')); else this.drawSector(s.sector);
            }
        },
        canvasFor(sector, id, w, h, z, mini) {
            let c = document.getElementById(id);
            if (!c) {
                c = document.createElement('canvas');
                c.id = id; c.width = w; c.height = h;
                c.style.cssText = 'position: absolute; pointer-events: none; z-index: ' + z;
                sector.appendElement(c, 0, 0);
            }
            this.sectors.set(id, { sector, mini });
            return c.getContext && c.getContext('2d');
        },
        drawSector(sector) {
            const m = TWMap.map, w = m.scale[0] * m.sectorSize, h = m.scale[1] * m.sectorSize,
                ctx = this.canvasFor(sector, 'hgmp_map_' + sector.x + '_' + sector.y, w, h, 10, false);
            if (!ctx) return;
            ctx.clearRect(0, 0, w, h);
            const origin = m.pixelByCoord(sector.x, sector.y), tile = TWMap.tileSize || m.scale;
            const P = (x, y) => { const p = m.pixelByCoord(x, y); return [p[0] - origin[0] + tile[0] / 2, p[1] - origin[1] + tile[1] / 2]; };
            ctx.lineCap = 'round';
            for (const l of this.lines) {
                const a = P(l.x1, l.y1), b = P(l.x2, l.y2);
                for (const [color, width] of [['rgba(0,0,0,0.55)', l.width + 2], [l.color, l.width]]) {
                    ctx.strokeStyle = color; ctx.lineWidth = width;
                    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
                }
                const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), px = a[0] + (b[0] - a[0]) * 0.65, py = a[1] + (b[1] - a[1]) * 0.65,
                    sz = 5 + 1.5 * l.width;
                ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang));
                ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5));
                ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath();
                ctx.fillStyle = l.color; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
            }
            const r = Math.min(tile[0], tile[1]) * 0.55;
            ctx.font = 'bold 11px Verdana, Arial, sans-serif'; ctx.textAlign = 'center';
            for (const t of this.labels) {
                const p = P(t.x, t.y);
                for (const [color, width] of [['rgba(0,0,0,0.6)', 5], [t.color, 3]]) {
                    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 2 * Math.PI); ctx.strokeStyle = color;
                    ctx.lineWidth = width; ctx.stroke();
                }
                ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(t.text, p[0], p[1] - r - 3); ctx.fillStyle = '#fff';
                ctx.fillText(t.text, p[0], p[1] - r - 3);
            }
        },
        drawMinimap() {
            const loaded = TWMap.minimap && TWMap.minimap._loadedSectors;
            for (const key in loaded || {}) this.drawMini(loaded[key], key);
        },
        drawMini(sector, key) {
            const ctx = this.canvasFor(sector, 'hgmp_mini_' + key, 250, 250, 11, true);
            if (!ctx) return;
            ctx.clearRect(0, 0, 250, 250);
            for (const l of this.lines) {
                ctx.strokeStyle = l.color; ctx.lineWidth = 1; ctx.beginPath();
                ctx.moveTo((l.x1 - sector.x) * 5 + 3, (l.y1 - sector.y) * 5 + 3); ctx.lineTo((l.x2 - sector.x) * 5 + 3, (l.y2 - sector.y) * 5 + 3);
                ctx.stroke();
            }
        },
    };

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
