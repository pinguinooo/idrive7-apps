'use strict';
/* output.js 0.4.7: the gauges' two layers on the HUD. With a fake client: made only in Large, Small and Bracket with a toggle on;
 * the fill's u_st only on a change (boost to 0.002, oil to 1 F), skipped while the socket is backed up and the newest sent next;
 * the HEAT SOAK mark as exactly one pixels op on its box, restored from the plain art; brightness and night dim on both layers;
 * never a u_on, an animation or an opacity toggle for the mark. With the real client and the fake service: the same steady run
 * with the three toggles off sends 0.4.3's ops exactly (C11), and a mark toggle is one F frame with one rect. */
const assert = require('assert');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');
const L = require('../../apps/adam_shiftlights/logic');
const G = require('../../apps/adam_shiftlights/geom');
const { createOutput } = require('../../apps/adam_shiftlights/output');
const { createSafety } = require('../../apps/adam_shiftlights/safety');
const { ClusterRender } = require('../../apps/adam_shiftlights/cluster_render_client');
const { createFake } = require('./fake_cluster_render');
const { Canvas } = require('../../kit/runtime/canvas.js');
const cfg = L.validateConfig(require('../../apps/adam_shiftlights/config')).cfg;

class FakeCR extends EventEmitter {
    constructor() { super(); FakeCR.last = this; this.sent = []; this.blocked = false; this.n = 0; }
    connect() {}
    close() {}
    effect(o) { this.sent.push(['effect', ++this.n, o]); return this.n; }
    image(o) { this.sent.push(['image', ++this.n, o]); return this.n; }
    uniform(ref, name, v) { this.sent.push(['uniform', ref, name, v.join(' ')]); }
    animate(ref, o) { this.sent.push(['animate', ref, o.keys]); return 1; }
    stop(ref) { this.sent.push(['stop', ref]); }
    set(ref, o) { this.sent.push(['set', ref, JSON.stringify(o)]); }
    pixels(ref, rects, buf) { let lit = 0; for (let i = 0; i < buf.length; i++) lit += buf[i] ? 1 : 0; this.sent.push(['pixels', ref, rects, buf.length, lit]); return true; }
    drop(ref) { this.sent.push(['drop', ref]); }
}
const quiet = { setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {} };
function rig() {
    const lines = [], log = { info: (m) => lines.push(m), warn: (m) => lines.push(m), error: (m) => lines.push('ERR ' + m) };
    const safety = createSafety({ cfg, log });
    const out = createOutput({ ClusterRender: FakeCR, log, cfg, guard: safety.guard, makeCanvas: (w, h) => new Canvas(w, h), timers: quiet, checkTimers: quiet });
    return { out, lines, cr: () => FakeCR.last };
}
const ON = { boost: true, oil: true, soak: true, warnings: [] };
const HUD = (style, g, more) => Object.assign({ style, size: 110, bright: 100, night: false, x: -80, y: 60, barX: 0, gauges: g || ON }, more);
const SEL = (style, g, more) => ({ cluster: { style: 'large', size: 100, bright: 100, night: false }, hud: HUD(style, g, more) });
const GV = (boost, oil, zone, soak) => ({ boost, oil, zone: zone || 0, soak: !!soak });
const A = (gauges, more) => Object.assign({ display: 'hud', active: true, sel: SEL('large'), states: { cluster: { lit: 0 }, hud: { lit: 0 } }, rpm: 3000,
    th: L.thresholds(cfg, cfg.modes.sportplus, 95), gear: 3, gauges }, more);
const refOf = (cr, role) => cr.sent.filter((m) => (m[0] === 'image' || m[0] === 'effect') && m[2].z === { gaugesImg: 3, gaugesFill: 4 }[role]).map((m) => m[1]).pop();
const stOf = (cr, ref, from) => cr.sent.slice(from || 0).filter((m) => m[0] === 'uniform' && m[1] === ref && m[2] === 'u_st').map((m) => m[3]);

module.exports = [
    ['0.4.7 output: the gauges image (z 3) and FS_GAUGE fill (z 4) in Large, Small and Bracket; none in Bar only, with all toggles off, or the cluster', () => {
        ['large', 'classic', 'bracket', 'bar'].forEach((style) => {
            const r = rig();
            r.out.apply(A(GV(0.3, 0.5), { sel: SEL(style) }));
            const made = r.cr().sent.filter((m) => m[0] === 'image' || m[0] === 'effect').map((m) => m[2].z);
            assert.deepStrictEqual(made.filter((z) => z >= 3), style === 'bar' ? [] : [3, 4], style);
        });
        const off = rig();
        off.out.apply(A(GV(0.3, 0.5), { sel: SEL('large', { boost: false, oil: false, soak: false, warnings: [] }) }));
        assert.deepStrictEqual(off.cr().sent.filter((m) => m[0] === 'image' || m[0] === 'effect').map((m) => m[2].z), [2, 0, 1]);
        const cl = rig();
        cl.out.apply(A(GV(0.3, 0.5), { display: 'cluster' }));
        assert.deepStrictEqual(cl.cr().sent.filter((m) => m[0] === 'image' || m[0] === 'effect').map((m) => m[2].target), ['panel']);
        // the fill's program and its static uniforms
        const r = rig();
        r.out.apply(A(GV(0.3, 0.5)));
        const cr = r.cr(), f = cr.sent.filter((m) => m[0] === 'effect' && m[2].z === 4)[0], ref = f[1];
        assert.ok(/uniform vec4 u_boost;/.test(f[2].fs) && /u_dash/.test(f[2].fs) && !/u_on/.test(f[2].fs));
        const names = cr.sent.filter((m) => m[0] === 'uniform' && m[1] === ref).map((m) => m[2]);
        assert.deepStrictEqual(names.slice(0, 8), ['u_rect', 'u_boost', 'u_oil', 'u_st', 'u_cream', 'u_amber', 'u_red', 'u_dash']);
        assert.deepStrictEqual(stOf(cr, ref).pop(), '0.3 0.5 1 0');
        assert.ok(r.lines.some((l) => /^cluster-render: gauges image \d+x\d+ \(\d+ bytes\), mark box \d+x\d+$/.test(l)), r.lines.join('\n'));
    }],
    ['0.4.7 output: the fill u_st goes only on a change, boost rounded to 0.002 and oil to 1 F; no reading is -1; the zone rides in u_st.w', () => {
        const r = rig();
        r.out.apply(A(GV(0.3, 0.5)));
        const cr = r.cr(), ref = refOf(cr, 'gaugesFill'), n0 = cr.sent.length;
        r.out.apply(A(GV(0.3, 0.5)));
        r.out.apply(A(GV(0.3004, 0.5 + 0.4 / 180)));
        assert.deepStrictEqual(stOf(cr, ref, n0), [], 'the same, or under a step: nothing');
        r.out.apply(A(GV(0.302, 0.5)));
        r.out.apply(A(GV(null, 0.85, 1)));
        r.out.apply(A(GV(1.4, -0.2, 2)));
        r.out.apply(A(GV(undefined, NaN, 7)));
        r.out.apply(A(GV(0.5, 92 / 180)));
        assert.deepStrictEqual(stOf(cr, ref, n0), ['0.302 0.5 1 0', '-1 0.85 1 1', '1 0 1 2', '-1 -1 1 0', '0.5 0.5111 1 0'], '4 decimals at most (the Check tab shows it)');
        assert.strictEqual(cr.sent.slice(n0).filter((m) => m[0] === 'uniform' && m[2] !== 'u_st').length, 0, 'nothing but u_st');
        assert.strictEqual(r.out.status().gauges.sends, 6);
    }],
    ['0.4.7 output: while the socket is backed up the fill is skipped (counted), and the next call sends the newest value', () => {
        const r = rig();
        r.out.apply(A(GV(0.1, 0.5)));
        const cr = r.cr(), ref = refOf(cr, 'gaugesFill'), n0 = cr.sent.length;
        cr.blocked = true;
        r.out.apply(A(GV(0.2, 0.5)));
        r.out.apply(A(GV(0.4, 0.5)));
        assert.deepStrictEqual([stOf(cr, ref, n0), r.out.status().gauges.skips], [[], 2]);
        cr.blocked = false;
        r.out.apply(A(GV(0.4, 0.5)));
        assert.deepStrictEqual(stOf(cr, ref, n0), ['0.4 0.5 1 0'], 'the newest, once');
    }],
    ['0.4.7 output: the HEAT SOAK mark is one pixels op on its box (drawn, then restored from the plain art); never opacity, u_on or an animation', () => {
        const r = rig();
        r.out.apply(A(GV(0.3, 0.5, 0, false)));
        const cr = r.cr(), ref = refOf(cr, 'gaugesImg'), spec = G.layersFor(cfg, 'hud', SEL('large')).filter((l) => l.role === 'gaugesImg')[0];
        const M = spec.geom.mark, box = { x: M.x - spec.rect.x, y: M.y - spec.rect.y, w: M.w, h: M.h };
        const whole = cr.sent.filter((m) => m[0] === 'pixels' && m[1] === ref);
        assert.deepStrictEqual(whole.map((m) => [m[2], m[3]]), [[null, spec.rect.w * spec.rect.h * 4]], 'the whole image once at make');
        const n0 = cr.sent.length;
        r.out.apply(A(GV(0.3, 0.5, 0, true)));
        r.out.apply(A(GV(0.31, 0.5, 0, true)));
        r.out.apply(A(GV(0.31, 0.5, 0, false)));
        const px = cr.sent.slice(n0).filter((m) => m[0] === 'pixels');
        assert.deepStrictEqual(px.map((m) => [m[1], m[2], m[3]]), [[ref, [box], box.w * box.h * 4], [ref, [box], box.w * box.h * 4]]);
        assert.ok(px[0][4] > 200 && px[1][4] === 0, 'drawn, then the box restored to the plain (empty) art: ' + px.map((m) => m[4]));
        assert.ok(!cr.sent.some((m) => m[0] === 'animate' || (m[0] === 'uniform' && m[2] === 'u_on' && (m[1] === ref || m[1] === refOf(cr, 'gaugesFill')))));
        assert.ok(!cr.sent.slice(n0).some((m) => m[0] === 'set'), 'no opacity change for the mark');
        assert.strictEqual(r.out.status().proof.layers.filter((l) => l.role === 'gaugesImg')[0].lastSent, 'opacity 1, mark off');
        // the toggle off makes no mark (a soak with the Heat soak toggle off has no box)
        const noMark = rig();
        noMark.out.apply(A(GV(0.3, 0.5, 0, true), { sel: SEL('large', { boost: true, oil: true, soak: false, warnings: [] }) }));
        assert.ok(noMark.lines.some((l) => /mark box none/.test(l)));
    }],
    ['0.4.7 output: brightness and night dim reach both gauge layers (image opacity, fill u_st.z), like the bracket', () => {
        const r = rig();
        r.out.apply(A(GV(0.3, 0.5)));
        const cr = r.cr(), img = refOf(cr, 'gaugesImg'), fill = refOf(cr, 'gaugesFill'), n0 = cr.sent.length;
        r.out.apply(A(GV(0.3, 0.5), { sel: SEL('large', ON, { bright: 60, night: true }) }));
        const lvl = L.levelOf(cfg, { bright: 60, night: true });
        assert.ok(cr.sent.slice(n0).some((m) => m[0] === 'set' && m[1] === img && m[2] === JSON.stringify({ opacity: lvl })));
        assert.deepStrictEqual(stOf(cr, fill, n0), ['0.3 0.5 ' + lvl + ' 0']);
    }],
    ['0.4.7 output, real client: with the three toggles off the steady run sends 0.4.3\'s exact ops; a mark toggle is one frame with one rect', async () => {
        const wait = (ms) => new Promise((res) => setTimeout(res, ms));
        let seq = 0;
        const run = async (make, sel) => {
            const sock = path.join(os.tmpdir(), 'sl-gout-' + process.pid + '-' + (++seq) + '.sock'), msgs = [];
            const fake = createFake(sock, (m) => msgs.push(m), null, {});
            const log = { info: () => {}, warn: () => {}, error: () => {} }, safety = createSafety({ cfg, log });
            const out = make({ ClusterRender, socketPath: sock, log, cfg, guard: safety.guard, makeCanvas: (w, h) => new Canvas(w, h), timers: quiet, checkTimers: quiet });
            const steps = [A(GV(0.1, 0.5)), A(GV(0.5, 0.6), { rpm: 6100, gear: 4 }), A(GV(0.9, 0.9, 2, true), { rpm: 6500 }), A(GV(null, null), { gear: 'N' })]
                .map((a) => Object.assign(a, { sel: sel(a.sel) }));
            for (const a of steps) { out.apply(a); await wait(40); }
            await wait(100);
            out.apply({ display: 'off', active: false });
            await new Promise((res) => fake.close(res));
            return msgs.filter((m) => m.op && m.op !== 'status').map((m) => { const c = Object.assign({}, m); delete c.t; delete c.conn; delete c.file; return JSON.stringify(c); });
        };
        const off = (s) => ({ cluster: s.cluster, hud: Object.assign({}, s.hud, { gauges: { boost: false, oil: false, soak: false, warnings: [] } }) });
        const old = await run(require('./output_0.4.3').createOutput, off);
        const now = await run(createOutput, off);
        assert.ok(old.length > 15, old.length + ' ops');
        assert.deepStrictEqual(now, old);
        const on = await run(createOutput, (s) => s);
        const frames = on.map(JSON.parse).filter((m) => m.op === 'frame');
        const spec = G.layersFor(cfg, 'hud', SEL('large')).filter((l) => l.role === 'gaugesImg')[0], M = spec.geom.mark;
        assert.ok(frames.some((f) => f.rects.length === 1 && JSON.stringify(f.rects[0]) === JSON.stringify({ x: M.x - spec.rect.x, y: M.y - spec.rect.y, w: M.w, h: M.h })), JSON.stringify(frames.map((f) => f.rects)));
    }],
];
