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
