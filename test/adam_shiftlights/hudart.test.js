'use strict';
/* hudart.js 0.4.7: the gauges' static art and the HEAT SOAK mark. Quad and line only (the GPU Recorder has no convex, KB-ANY-198),
 * drawn on the kit Canvas and on the Recorder played onto a Canvas; every lit pixel inside geom.gauges' ink box (default place and
 * the worst Size x Move corners); the mark changes pixels only inside its box; a toggle off draws nothing in its slot; every new
 * glyph draws a stroke; the bracket's own numerals and gear are unchanged. */
const assert = require('assert');
const path = require('path');
const H = require('../../apps/adam_shiftlights/hudart');
const G = require('../../apps/adam_shiftlights/geom');
const L = require('../../apps/adam_shiftlights/logic');
const KIT = path.join(__dirname, '..', '..', 'kit', 'runtime');
const { Canvas } = require(path.join(KIT, 'canvas.js'));
const { Recorder, play } = require(path.join(KIT, 'record.js'));
const cfg = L.validateConfig(require('../../apps/adam_shiftlights/config')).cfg;

const ON = { boost: true, oil: true, soak: true };
const at = (size, x, y, on) => G.hudLayout(cfg, { style: 'large', size, x, y, barX: 0, gauges: on || ON }, () => {}).gauges;
/** A canvas-shaped recorder of calls. */
function rec() {
    const calls = [];
    const fn = (name) => function () { calls.push([name].concat([].slice.call(arguments))); return this; };
    return { calls, quad: fn('quad'), line: fn('line'), fillRect: fn('fillRect'), convex: fn('convex'), text: fn('text'), polyline: fn('polyline'), arc: fn('arc') };
}
/** Lit pixels of an 800 x 480 canvas: [[x, y], ...]. */
function lit(cv) {
    const out = [];
    for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) { const i = (y * cv.w + x) * 4; if (cv.d[i] + cv.d[i + 1] + cv.d[i + 2] > 0) out.push([x, y]); }
    return out;
}
const draw = (g, soak, CV) => {
    const cv = CV ? CV() : new Canvas(800, 480).clear('#000000');
    H.drawGauges(cv, g, cfg.colors, 0, 0);
    if (soak) H.drawSoakMark(cv, g, cfg.colors.a, 0, 0);
    return cv;
};
const inBox = (p, b, tol) => p[0] >= b.x0 - tol && p[0] < b.x1 + tol && p[1] >= b.y0 - tol && p[1] < b.y1 + tol;

module.exports = [
    ['0.4.7 drawGauges and drawSoakMark call only quad and line', () => {
        const r = rec();
        H.drawGauges(r, at(110, -80, 60), cfg.colors, 0, 0);
        H.drawSoakMark(r, at(110, -80, 60), cfg.colors.a, 0, 0);
        const names = Array.from(new Set(r.calls.map((c) => c[0]))).sort();
        assert.deepStrictEqual(names, ['line', 'quad']);
        assert.ok(r.calls.length > 60, r.calls.length + ' calls');
    }],
    ['0.4.7 every lit pixel lies in the ink box (1 px for anti-aliasing), at the default place and at the four 120 % corners and 70 %', () => {
        [[110, -80, 60], [100, 0, 0], [120, 100, 60], [120, -100, 60], [120, 100, -60], [120, -100, -60], [70, -100, -60], [70, 100, 60]].forEach((c) => {
            const g = at(c[0], c[1], c[2]), px = lit(draw(g, true));
            assert.ok(px.length > 1500, c + ': ' + px.length + ' lit');
            const out = px.filter((p) => !inBox(p, g.ink, 1));
            assert.deepStrictEqual(out.slice(0, 5), [], c.join(' ') + ': outside ' + JSON.stringify(g.ink));
            const V = cfg.hud.visible;
            assert.ok(px.every((p) => p[0] >= V.x0 && p[0] < V.x1 && p[1] >= V.y0 && p[1] < V.y1), c + ': inside the visible box');
            const R = g.rect;
            assert.ok(px.every((p) => p[0] >= R.x && p[0] < R.x + R.w && p[1] >= R.y && p[1] < R.y + R.h), c + ': inside the image rect');
        });
    }],
    ['0.4.7 the HEAT SOAK mark changes pixels only inside its box, and draws amber', () => {
        const g = at(110, -80, 60), a = draw(g, false), b = draw(g, true), M = g.mark;
        let changed = 0;
        for (let y = 0; y < 480; y++) for (let x = 0; x < 800; x++) {
            const i = (y * 800 + x) * 4;
            if (a.d[i] !== b.d[i] || a.d[i + 1] !== b.d[i + 1] || a.d[i + 2] !== b.d[i + 2]) {
                changed++;
                assert.ok(x >= M.x && x < M.x + M.w && y >= M.y && y < M.y + M.h, 'changed at ' + x + ',' + y + ' outside ' + JSON.stringify(M));
            }
        }
        assert.ok(changed > 200, changed + ' pixels');
        // nothing of the gauges' art sits in the mark box (restoring it from the plain art loses nothing)
        for (let y = M.y; y < M.y + M.h; y++) for (let x = M.x; x < M.x + M.w; x++) { const i = (y * 800 + x) * 4; assert.strictEqual(a.d[i] + a.d[i + 1] + a.d[i + 2], 0, x + ',' + y); }
        const amber = [1, 3, 5].map((i) => parseInt(cfg.colors.a.slice(i, i + 2), 16));
        let full = 0;
        for (let i = 0; i < b.d.length; i += 4) if (b.d[i] === amber[0] && b.d[i + 1] === amber[1] && b.d[i + 2] === amber[2]) full++;
        assert.ok(full > 100, 'amber pixels ' + full);
    }],
    ['0.4.7 a gauge switched off draws nothing in its slot; the other one is pixel for pixel the same', () => {
        const both = draw(at(110, -80, 60, { boost: true, oil: true, soak: false }));
        const oil = draw(at(110, -80, 60, { boost: false, oil: true, soak: false }));
        const boost = draw(at(110, -80, 60, { boost: true, oil: false, soak: false }));
        for (let i = 0; i < both.d.length; i += 4) {
            const s = (c) => c.d[i] + c.d[i + 1] + c.d[i + 2];
            if (s(oil) > 0) assert.strictEqual(both.d[i], oil.d[i]);
            if (s(boost) > 0) assert.strictEqual(both.d[i], boost.d[i]);
            assert.ok(!(s(oil) > 0 && s(boost) > 0), 'the slots never overlap');
        }
        assert.ok(lit(oil).length > 500 && lit(boost).length > 500);
    }],
    ['0.4.7 the same art through the GPU Recorder (played onto a Canvas) as on the Canvas', () => {
        const g = at(110, -80, 60), cv = draw(g, true);
        const r = new Recorder(800, 480, { textScale: 1 }).reset();
        H.drawGauges(r, g, cfg.colors, 0, 0);
        H.drawSoakMark(r, g, cfg.colors.a, 0, 0);
        const out = new Canvas(800, 480).clear('#000000');
        play(r.words(), out);
        const a = lit(cv).length, b = lit(out).length;
        assert.ok(b > 1500 && Math.abs(a - b) <= a * 0.02, 'canvas ' + a + ', recorder ' + b);
        assert.ok(lit(out).every((p) => inBox(p, g.ink, 1)));
    }],
    ['0.4.7 every new glyph draws at least one stroke; text widths match the design (psi 29.93, HEAT SOAK 107.86)', () => {
        ['p', 's', 'i', 'F', 'H', 'E', 'A', 'T', 'S', 'O', 'K', '°'].forEach((c) => {
            assert.ok(H.GLYPHS[c], c);
            const r = rec();
            H.text(r, c, 10, 10, cfg.hudStyles.gauges.text, '#ffffff', 'left', (p) => p, 1);
            assert.ok(r.calls.filter((x) => x[0] === 'line').length >= 1, c);
        });
        const T = cfg.hudStyles.gauges.text;
        assert.ok(Math.abs(H.textWidth('psi', T) - 29.93) < 0.02, H.textWidth('psi', T));
        assert.ok(Math.abs(H.textWidth('HEAT SOAK', T) - 107.86) < 0.02, H.textWidth('HEAT SOAK', T));
        const r = rec();
        H.text(r, ' ', 0, 0, T, '#ffffff', 'left', (p) => p, 1);
        assert.strictEqual(r.calls.length, 0, 'a space draws nothing');
    }],
    ['0.4.7 the bracket numerals keep 0.4.6\'s glyph gap (0.42 u; the gauges use their own text())', () => {
        const r = rec(), h = 13.2, u = h / 1.6, wd = u * 1.15, gap = 0.42 * u;
        H.digits(r, '15', 100, 100, h, '#ffffff', 1.15, 3.12, 0, 0, 1);
        const x0 = 100 - (0.55 * wd + gap + wd) / 2;
        // '1' starts at (.05, .34), '5' at (1, 0) of its own box
        assert.ok(Math.abs(r.calls[0][1] - (x0 + 0.05 * wd)) < 1e-9, r.calls[0][1]);
        const five = r.calls.filter((c) => Math.abs(c[2] - (100 - h / 2)) < 1e-9 && c[1] > x0 + wd)[0];
        assert.ok(five && Math.abs(five[1] - (x0 + 0.55 * wd + gap + wd)) < 1e-9, JSON.stringify(r.calls));
    }],
];
