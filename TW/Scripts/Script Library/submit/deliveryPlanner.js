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

        // Every rule starts with the window's own id (written as § here), so nothing else on the page changes.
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
    § .hg-helptext b.t { display: block; font-size: 14px; color: #603000; margin: 12px 0 3px; }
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
    § .hg-list th { position: sticky; top: 0; z-index: 1; background: #c1a264; color: #2f1d08; text-align: left; padding: 5px 8px; white-space: nowrap; }
    § .hg-list td { background: #fff8e6; padding: 4px 8px; border-top: 1px solid #ecdcb4; white-space: nowrap; }
    § .hg-list .n { text-align: right; }
    § .hg-list tr.done td { background: #dcefc4; }
    § .hg-list tr.sent td { background: #eef3c9; }
    § .hg-list tr.old td { background: #e7e2d6; }
    § .hg-list tr.next td { background: #ffe39a; font-weight: bold; }
    § .hg-list tr.bad td { background: #f3c3b8; font-weight: bold; }
    § .hg-mapbox { position: relative; }
    § canvas { display: block; width: 100%; background: #fff8ee; border: 1px solid #d3b983; border-radius: 4px; cursor: crosshair; }
    § .hg-tip { position: absolute; z-index: 2; pointer-events: none; background: #f4e4bc; border: 1px solid #603000; border-radius: 3px; padding: 3px 7px; white-space: nowrap; }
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
            if (f.type === 'checkbox') return open + '<label class="hg-choice"><input type="checkbox"' + idAttr(f.id) + (f.value ? ' checked' : '') + '> <span>' + f.label + '</span></label>' + help + '</div>';
            if (f.type === 'radio') {
                return open + '<span>' + f.label + '</span><div>' + f.options.map(([v, l]) => '<label class="hg-choice"><input type="radio" name="' + name + '" value="' + v + '"' + (v === f.value ? ' checked' : '') + '> <span>' + l + '</span></label>').join('') + '</div>' + help + '</div>';
            }
            const limits = ['min', 'max', 'step'].map((k) => (f[k] == null ? '' : ' ' + k + '="' + f[k] + '"')).join('');
            return open + '<label for="' + name + '">' + f.label + '</label><div><input type="' + f.type + '"' + idAttr(f.id) + limits + ' value="' + (f.value == null ? '' : f.value) + '">' + (f.unit ? '<span class="hg-unit">' + f.unit + '</span>' : '') + '</div>' + help + '</div>';
        }
        const section = (title, html, cls) => '<fieldset' + (cls ? ' class="' + cls + '"' : '') + '><legend>' + title + '</legend>' + html + '</fieldset>';
        const more = (title, html) => '<details><summary>' + title + '</summary>' + html + '</details>';
        const button = (id, label, main) => '<button type="button" class="' + (main ? 'hg-main' : 'hg-btn') + '"' + idAttr(id) + '>' + label + '</button>';
        const empty = (id, text) => '<div class="hg-empty"' + idAttr(id) + '>' + text + '</div>';
        const stats = (cards) => cards.map(([value, label]) => '<div><b>' + value + '</b>' + label + '</div>').join('');
        // The one large button, what it will do next, and how far along it is. Ids: go, next, bar, status, log.
        const goPanel = (label, promise, extra) => '<div class="hg-go">' + button('go', label, true) + '<div class="hg-next"' + idAttr('next') + '></div><div class="hg-bar"><i' + idAttr('bar') + '></i></div><div><b' + idAttr('status') + '></b> <span>' + promise + '</span></div>' + (extra || '') + '<div class="hg-log"' + idAttr('log') + '></div></div>';
        // columns: [title, isNumber]; rows: arrays of plain text. Row n can be found again with rowAt(id, n).
        function table(id, columns, rows) {
            const cls = columns.map((c) => (c[1] ? ' class="n"' : ''));
            $(id).innerHTML = '<table class="hg-list"><thead><tr>' + columns.map((c, i) => '<th' + cls[i] + '>' + c[0] + '</th>').join('') + '</tr></thead><tbody>' +
                rows.map((r) => '<tr>' + r.map((cell, i) => '<td' + cls[i] + '>' + esc(cell) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
        }
        const rowsOf = (id) => [...$(id).querySelectorAll('tbody tr')];
        // Colours one row and writes its status (2nd column); the next one is kept in view
        function markRow(id, tr, state, text) {
            if (tr.className !== state) tr.className = state;
            const cell = tr.cells[1];
            if (cell.textContent !== text) cell.textContent = text;
            if (state === 'next') { const box = $(id), top = tr.offsetTop - 60; if (Math.abs(box.scrollTop - top) > 90) box.scrollTop = top; }
        }

        // ---------------------------------------------------------------- the window
        const onTab = [];
        function showTab(key) {
            root.querySelectorAll('.hg-pane[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== key; });
            root.querySelectorAll('.hg-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
            onTab.forEach((f) => f(key));
        }
        // tabs: [{ key, label, html }]; the Help tab is added here
        function build(scriptTabs) {
            const tabs = scriptTabs.concat({ key: 'help', label: 'Help', html: '<div class="hg-helptext">' + o.help.map(([heading, html]) => '<b class="t">' + heading + '</b>' + html).join('') + '</div>' });
            const tool = (act, sign, label) => '<button type="button" data-act="' + act + '" title="' + label + '" aria-label="' + label + '">' + sign + '</button>';
            root.innerHTML =
                '<div class="hg-top"><img class="hg-logo" src="' + LOGO + '" alt="higamy"><span class="hg-name">' + o.name + ' <small>v' + o.version + '</small></span>' +
                '<span class="hg-tools">' + tool('help', 'Help', 'What this script does and how to use it') + tool('min', '&minus;', 'Minimise') + tool('close', '&times;', 'Close') + '</span></div>' +
                '<div class="hg-tabs" role="tablist">' + tabs.map((t) => '<button type="button" role="tab" data-tab="' + t.key + '">' + t.label + '</button>').join('') + '</div>' +
                '<div class="hg-stop"' + idAttr('stop') + ' role="alert" hidden></div>' +
                '<div class="hg-in">' + tabs.map((t) => '<div class="hg-pane" data-pane="' + t.key + '">' + t.html + '</div>').join('') + '</div>' +
                '<div class="hg-foot"><span>Made by higamy</span><span>' + o.needs + '</span></div>';
            document.body.appendChild(root);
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
        const show = () => { root.hidden = false; root.classList.remove('hg-min'); };
        const stop = (title, text) => { const box = $('stop'); box.innerHTML = '<b></b><span></span>'; box.firstChild.textContent = title; box.lastChild.textContent = text; box.hidden = false; root.classList.remove('hg-min'); };
        const message = (text, bad) => { $('msg').textContent = text; $('msg').className = bad ? 'hg-bad' : ''; };
        const log = (text, bad) => { const d = document.createElement('div'); d.textContent = text; if (bad) d.className = 'hg-bad'; $('log').prepend(d); };
        const progress = (done, total) => { $('bar').style.width = (total ? Math.round((100 * done) / total) : 0) + '%'; };

        // The send button: one press, one call of `run`. Enter works only while this button has the focus. Keeping Enter
        // down counts as pressing again (the browser repeats the key), but only if it was first pressed on this button, so
        // an Enter that was held on another button never carries over. `run` ignores a press while a request is under way.
        function onPress(btn, run) {
            let pressedHere = false;
            btn.addEventListener('click', run);
            window.addEventListener('keydown', (e) => { if (!e.repeat) pressedHere = e.key === 'Enter' && e.target === btn; }, true);
            window.addEventListener('keyup', () => { pressedHere = false; }, true);
            btn.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.metaKey) return;
                e.preventDefault();
                if (pressedHere && !btn.disabled) run();
            });
        }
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
        //   describe: HTML for the box under the map
        const mapHtml = '<div class="hg-mapbox"><canvas' + idAttr('map') + ' width="1000" height="680"></canvas><div class="hg-tip"' + idAttr('tip') + ' hidden></div></div>' +
            '<div class="hg-key"' + idAttr('key') + '></div><div class="hg-detail"' + idAttr('detail') + '></div>' +
            '<p class="hg-help">Point at a village to see its path, click to keep it. Scroll to zoom, drag to move, double-click to reset.</p>';
        function villageMap(opt) {
            const canvas = $('map'), tip = $('tip'), INK = '#2f1d08', PAPER = '#fff8ee';
            const order = Object.keys(opt.roles);
            let nodes = [], edges = [], byId = new Map(), zoom = 1, panX = 0, panY = 0, hoverId = null, pinnedId = null, view = null;
            const starPoints = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R; return [cx + d * Math.cos(a), cy + d * Math.sin(a)]; });
            const icon = (role) => {
                const at = 'fill="' + role.color + '" stroke="' + INK + '" stroke-width=".8"';
                if (role.shape === 'star') return '<polygon points="' + starPoints(10, 10, 9, 4.2).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ') + '" ' + at + '/>';
                if (role.shape === 'diamond') return '<polygon points="10,2 18,10 10,18 2,10" ' + at + '/>';
                if (role.shape === 'ring') return '<circle cx="10" cy="10" r="5.5" fill="none" stroke="' + role.color + '" stroke-width="2.5"/>';
                return '<circle cx="10" cy="10" r="6" ' + at + '/>';
            };
            $('key').innerHTML = order.slice().reverse().map((k) => '<span><svg viewBox="0 0 20 20" aria-hidden="true">' + icon(opt.roles[k]) + '</svg>' + opt.roles[k].label + '</span>').join('');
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
                const rough = Math.max(vx, vy) / 8, mag = Math.pow(10, Math.floor(Math.log10(rough))), nm = rough / mag, step = Math.max(1, (nm < 1.5 ? 1 : nm < 3.5 ? 2 : nm < 7.5 ? 5 : 10) * mag);
                ctx.strokeStyle = '#e6dcc3'; ctx.lineWidth = 0.7; ctx.font = '12px Verdana, Arial, sans-serif'; ctx.fillStyle = '#7a5c4d';
                ctx.textAlign = 'center';
                for (let x = Math.ceil(x0 / step) * step; x <= x0 + vx; x += step) { const c = P(x, 0)[0]; ctx.beginPath(); ctx.moveTo(c, m.t); ctx.lineTo(c, H - m.b); ctx.stroke(); ctx.fillText(String(x), c, H - m.b + 17); }
                ctx.textAlign = 'right';
                for (let y = Math.ceil(y0 / step) * step; y <= y0 + vy; y += step) { const c = P(0, y)[1]; ctx.beginPath(); ctx.moveTo(m.l, c); ctx.lineTo(W - m.r, c); ctx.stroke(); ctx.fillText(String(y), m.l - 6, c + 4); }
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
                    ctx.beginPath(); ctx.moveTo(px + sz * Math.cos(ang), py + sz * Math.sin(ang)); ctx.lineTo(px + sz * Math.cos(ang + 2.5), py + sz * Math.sin(ang + 2.5)); ctx.lineTo(px + sz * Math.cos(ang - 2.5), py + sz * Math.sin(ang - 2.5)); ctx.closePath();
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
                    ctx.strokeStyle = role.shape === 'ring' ? role.color : role.shape === 'star' ? INK : PAPER; ctx.lineWidth = role.shape === 'dot' ? 1 : 2; ctx.stroke();
                    if (n.id === hoverId || n.id === pinnedId) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 2 * Math.PI); ctx.strokeStyle = '#8e2a1b'; ctx.lineWidth = 2.5; ctx.stroke(); }
                }
                ctx.globalAlpha = 1; ctx.font = 'bold 13px Verdana, Arial, sans-serif';
                for (const n of nodes) {
                    const top = opt.roles[n.role].shape === 'star';
                    if (!top && !(rel && rel.nodes.has(n.id))) continue;
                    const [cx, cy] = P(n.x, n.y), ty = cy + (top ? -12 : 5);
                    ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.strokeText(n.name, cx + 13, ty); ctx.fillStyle = INK; ctx.fillText(n.name, cx + 13, ty);
                }
                ctx.restore();
            }
            const place = (e) => { const r = canvas.getBoundingClientRect(), k = canvas.width / (r.width || 1); return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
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
                tip.textContent = n.name + ' (' + n.x + '|' + n.y + ') - ' + opt.roles[n.role].label;
                tip.style.left = Math.max(0, Math.min(e.clientX - box.left + 14, box.width - tip.offsetWidth - 4)) + 'px'; tip.style.top = e.clientY - box.top + 14 + 'px';
            });
            canvas.addEventListener('mouseleave', () => { tip.hidden = true; if (hoverId != null) { hoverId = null; draw(); detail(); } });
            canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(20, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); draw(); }, { passive: false });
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
                    byId = new Map(nodes.map((n) => [n.id, n])); zoom = 1; panX = 0; panY = 0; hoverId = null; pinnedId = null;
                    draw(); detail();
                },
            };
        }

        return { root, $, esc, fmt, idAttr, field, section, more, button, empty, stats, goPanel, table, rowsOf, markRow, build, showTab, onTab, show, stop, message, log, progress, onPress, copyButton, mapHtml, villageMap };
    }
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
    // ==================================================================== planning (calculation only, no page access)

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
