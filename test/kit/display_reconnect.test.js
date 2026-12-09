'use strict';
// kit display.js / renderd.js against a stand-in renderer on a Unix socket in a temp folder: an app in front without
// the controller connects again (at most 3 times, 30 s apart, a clock set back counts as due), and a new connection
// gets the last frame's touch claims without a new frame. Rewritten from upstream's kit/tools/test_runtime.js cases
// in 183ff79 and 744d226 (cauliflowermossgrape/idrive7-apps, MIT).
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const KIT = path.join(__dirname, '..', '..', 'kit', 'runtime');
const FRAME = 7, CLAIM = 9, READY = 101, TICK = 102, X_READY = 0x4d520101, X_STATE = 0x4d520102;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const u32 = function () { return Buffer.from(new Uint32Array(Array.prototype.slice.call(arguments)).buffer); };
function msg(type, p) {
    const b = Buffer.alloc(8 + p.length + ((4 - (p.length & 3)) & 3));
    b.writeUInt32LE(type, 0); b.writeUInt32LE(b.length - 8, 4); p.copy(b, 8);
    return b;
}
async function waitFor(fn, ms) {
    for (const t0 = Date.now(); Date.now() - t0 < (ms || 2000); await sleep(10)) if (fn()) return true;
    return false;
}
// caps: 1 touch, 2 controller, 4 front gate
const ready = (c, caps) => { c.send(X_READY, u32(1, 1, caps)); c.send(READY, u32(4, 1920, 720, 1)); };
const front = (c) => c.send(X_STATE, u32(1, 1, 1));

/**
 * A Display on a stand-in renderer, the kit running the screen, shown. display.js and renderd.js are loaded fresh
 * with MGU_RENDERD_SOCKET pointing at the temp socket (renderd reads it at load) and put back afterwards, so other
 * test files keep theirs. caps: what each new connection's renderer offers.
 */
async function setup(caps) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-disp-'));
    const sock = path.join(dir, 'render.sock');
    const conns = [];
    const server = net.createServer((s) => {
        const c = { s, frames: 0, claims: [], buf: Buffer.alloc(0), send: (t, p) => { if (!s.destroyed) s.write(msg(t, p)); } };
        s.on('data', (d) => {
            c.buf = Buffer.concat([c.buf, d]);
            while (c.buf.length >= 8) {
                const t = c.buf.readUInt32LE(0), n = c.buf.readUInt32LE(4);
                if (c.buf.length < 8 + n) break;
                const body = c.buf.slice(8, 8 + n);
                c.buf = c.buf.slice(8 + n);
                if (t === FRAME) { c.frames++; c.send(TICK, u32(c.frames, 0)); }
                if (t === CLAIM) c.claims.push({ n: body.readUInt32LE(0), frames: c.frames });
            }
        });
        s.on('error', () => {});
        conns.push(c);
        ready(c, caps.value);
    });
    await new Promise((r) => server.listen(sock, r));
    const keys = ['display', 'renderd'].map((f) => require.resolve(path.join(KIT, f)));
    const saved = keys.map((k) => require.cache[k]);
    const env = process.env.MGU_RENDERD_SOCKET;
    process.env.MGU_RENDERD_SOCKET = sock;
    keys.forEach((k) => { delete require.cache[k]; });
    const { Display } = require(path.join(KIT, 'display'));
    const themes = require(path.join(KIT, 'themes'));
    keys.forEach((k, i) => { if (saved[i]) require.cache[k] = saved[i]; else delete require.cache[k]; });
    if (env === undefined) delete process.env.MGU_RENDERD_SOCKET; else process.env.MGU_RENDERD_SOCKET = env;

    const lines = [];
    const log = { info: (l) => lines.push(l), warn: (l) => lines.push(l), debug() {}, error: (l) => lines.push('ERR ' + l) };
    const ui = { rhmi: null, close() {}, visible() {}, onVisible() {}, isVisible: (n) => n === 'MAIN' };
    const spec = { id: 'test', title: 'Test', screens: [{ name: 'MAIN', kind: 'canvas', buttons: [['BTN_ALL', 'All']] }] };
    const d = new Display(ui, log, spec, { get: () => undefined, onChange() {} }, () => themes.theme());
    assert(await waitFor(() => conns.length && d.gpu && d.gpu.ready && d.own(), 3000), 'display on the stand-in renderer');
    return {
        d, conns, lines,
        page(v) { const r = d.canvas(1600, 520); r.fillRect(100, 100, 400, 200, '#ff0000'); r.fillRect(0, 300, v, 10, '#00ff00'); d.present('MAIN', r, () => Promise.resolve()); },
        end() { try { d.closeSheet(); } catch (e) { /* */ } if (d.gpu) d.gpu.close(); clearInterval(d.keepTimer); clearInterval(d.poll); server.close(); },
    };
}

module.exports = [
    ['in front without the controller: connected again at most 3 times, 30 s apart', async () => {
        const caps = { value: 1 | 4 };                       // touch and the front gate, never the controller
        const t = await setup(caps);
        try {
            const last = () => t.conns[t.conns.length - 1];
            const settled = (n) => waitFor(() => t.conns.length === n && t.d.gpu.ready, 3000);
            front(last());
            assert(await settled(2), 'connected again at once (' + t.conns.length + ' connections)');
            assert(t.lines.some((l) => /connecting to the renderer again \(1\/3\)/.test(l)), 'logged 1/3');
            front(last()); await sleep(150);
            assert.strictEqual(t.conns.length, 2, 'not again within 30 s');
            t.d.ctlTryT -= 30001; front(last());
            assert(await settled(3), 'again after 30 s (' + t.conns.length + ')');
            t.d.ctlTryT -= 30001; front(last());
            assert(await settled(4), 'a third time after 30 s more (' + t.conns.length + ')');
            t.d.ctlTryT -= 30001; front(last()); await sleep(200);
            assert.strictEqual(t.conns.length, 4, 'never a fourth time');
            assert.strictEqual(t.d.ctlTries, 3);
        } finally { t.end(); }
    }],
    ['in front with the controller: never connected again', async () => {
        const t = await setup({ value: 1 | 2 | 4 });
        try {
            front(t.conns[0]); await sleep(200);
            assert.strictEqual(t.conns.length, 1);
            assert.ok(!t.d.ctlTries, 'no try counted');
        } finally { t.end(); }
    }],
    ['the clock set back an hour after a try: the next try is due (KB-ANY-204)', async () => {
        const t = await setup({ value: 1 | 4 });
        try {
            front(t.conns[0]);
            assert(await waitFor(() => t.conns.length === 2 && t.d.gpu.ready, 3000), 'first try');
            t.d.ctlTryT = Date.now() + 3600e3;               // the last try "an hour from now": the clock went back
            front(t.conns[1]);
            assert(await waitFor(() => t.conns.length === 3 && t.d.gpu.ready, 3000), 'tried again (' + t.conns.length + ')');
            assert.strictEqual(t.d.ctlTries, 2);
        } finally { t.end(); }
    }],
    ['a new connection gets the last frame\'s claims without a new frame', async () => {
        const caps = { value: 1 | 4 };
        const t = await setup(caps);
        try {
            t.page(10);
            assert(await waitFor(() => t.conns[0].claims.some((c) => c.n > 0)), 'the page claimed');
            caps.value = 1 | 2 | 4;                          // the new connection offers the controller
            front(t.conns[0]);
            assert(await waitFor(() => t.conns.length === 2 && t.d.gpu.ready && t.d.gpu.info.controller, 3000), 'connected again');
            const c = t.conns[1];
            assert(await waitFor(() => c.claims.some((x) => x.n > 0), 1000), 'claims on the new connection: ' + JSON.stringify(c.claims));
            const first = c.claims.filter((x) => x.n > 0)[0];
            assert.strictEqual(first.frames, 0, 'claimed before any frame on it: ' + JSON.stringify(c.claims));
        } finally { t.end(); }
    }],
];
