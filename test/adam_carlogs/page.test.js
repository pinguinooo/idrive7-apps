'use strict';
/* Car Logs' page (apps/adam_carlogs/page.js) and its connection to the helper (client.js), Node 8: every helper state
 * draws its lines and shows its buttons (on a recording canvas); only a well-formed address becomes a QR code; the
 * minutes come from a clock that never goes back (the wall clock set back an hour changes nothing); no answer in 150 s
 * is an error; and the client against a fake helper socket: one connection per collection, Turn off sends off, close
 * ends it, a missing or refusing socket and a helper that stops each say so. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');

const APP = path.join(__dirname, '..', '..', 'apps', 'adam_carlogs');
const { Page, URL_RE } = require(path.join(APP, 'page.js'));
const { Client } = require(path.join(APP, 'client.js'));
const QR = require(path.join(APP, 'qr.js'));

const T = { bg: '#000000', text: '#ffffff', dim: '#888888', warn: '#ffb020', crit: '#ef2b2d' };
const URL = 'http://192.168.100.1:8473/#' + '0123456789abcdef'.repeat(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) {
    const end = Date.now() + (ms || 3000);
    for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(10); }
}
function canvas() {
    const cv = { texts: [], rects: 0 };
    cv.text = (s, x, y, size, c, o) => { assert.ok(o && o.literal, 'drawn literally: ' + s); assert.ok(x >= 0 && x < 1600 && y > 0 && y < 520, 'on the page: ' + s); cv.texts.push(s); };
    cv.fillRect = () => { cv.rects++; };
    return cv;
}
function page() {
    const clock = { now: 1000000 };
    const p = new Page({ QR, clock: () => clock.now });
    return { p, clock, drawn: () => { const cv = canvas(); p.draw(cv, T); return cv; } };
}
const ev = (state, more) => Object.assign({ ev: 'carlogs', state }, more || {});
const made = [];
function tmpSock() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'acl-c-')); made.push(d); return path.join(d, 's'); }
const tidy = () => made.splice(0).forEach((d) => require('child_process').spawnSync('rm', ['-rf', d]));
// a fake helper: each connection's lines in got[], answer(conn, line) to reply
function fakeHelper(sock, answer) {
    const h = { conns: [], got: [] };
    h.server = net.createServer((c) => {
        h.conns.push(c);
        let buf = '';
        c.setEncoding('utf8');
        c.on('data', (d) => {
            buf += d;
            let i;
            while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); h.got.push(JSON.parse(l)); if (answer) answer(c, JSON.parse(l)); }
        });
        c.on('error', () => {});
    });
    return new Promise((r) => h.server.listen(sock, () => r(h)));
}

module.exports = [
    ['every state: its lines and buttons (confirm, collecting, ready with and without a code, done, error, missing, off)', () => {
        const { p, drawn } = page();
        const has = (re) => assert.ok(drawn().texts.some((s) => re.test(s)), re + ' in ' + JSON.stringify(drawn().texts));
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: true, BTN_OFF: false });
        has(/^Collect the car's logs into one file for your phone\?$/); has(/^Read-only: nothing on the car changes/); has(/^Park first, then press Collect\.$/);
        p.collecting();
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: false, BTN_OFF: true });
        has(/^Collecting\.\.\.$/);
        p.event(ev('ready', { url: URL, expires: 600, size: 1000, files: 9 }));
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: false, BTN_OFF: true });
        const cv = drawn();
        assert.ok(cv.rects > 50, 'the QR code drawn: ' + cv.rects);
        assert.deepStrictEqual(cv.texts, ['1. Connect the phone to the car\'s Wi-Fi hotspot', '2. Scan this code with its camera',
            '3. Save the file, then send it to Claude', 'Address 192.168.100.1:8473 · turns off by itself in 10 min']);
        p.event(ev('ready', { url: null, expires: 300 }));
        assert.strictEqual(drawn().rects, 0, 'no code without an address');
        has(/^Waiting for the car's Wi-Fi hotspot$/); has(/^The file is kept for 5 min$/);
        p.event(ev('done'));
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: true, BTN_OFF: false });
        has(/^Downloaded\. The file is gone from the car\.$/);
        p.event(ev('error', { error: 'the server did not start' }));
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: true, BTN_OFF: false });
        has(/^Could not collect the logs: the server did not start$/);
        p.event(ev('missing'));
        assert.deepStrictEqual(p.buttons(), { BTN_COLLECT: true, BTN_OFF: false });
        has(/^The Car Logs helper is not running yet\.$/); has(/next start of the head unit/); has(/remove Car Logs in the Store and install it again/);
        p.event(ev('off'));
        assert.strictEqual(p.state(), 'confirm');
        p.event({ ev: 'remote', state: 'done' });
        assert.strictEqual(p.state(), 'confirm', 'another event is no Car Logs state');
        ['collecting', 'ready', 'done', 'error', 'missing', 'confirm'].forEach((s) => assert.ok(drawn().texts.every((t) => !/km\/h|kph|°C/.test(t))));
    }],
    ['only a well-formed address becomes a code (https, a host name, a short token, a path after it, another port form)', () => {
        const { p, drawn } = page();
        ['https://192.168.100.1:8473/#' + 'a'.repeat(32), 'http://evil.example:8473/#' + 'a'.repeat(32), 'http://192.168.100.1:8473/#' + 'a'.repeat(31),
            'http://192.168.100.1:8473/#' + 'a'.repeat(32) + '/x', 'http://192.168.100.1:8473/x#' + 'a'.repeat(32), 'http://192.168.100.1/#' + 'a'.repeat(32),
            'http://192.168.100.1:8473/#' + 'A'.repeat(32), 42].forEach((u) => {
            p.event(ev('ready', { url: u, expires: 600 }));
            assert.strictEqual(p.st.url, null, String(u));
            assert.strictEqual(drawn().rects, 0, String(u));
        });
        assert.ok(URL_RE.test(URL));
        p.event(ev('error', { error: 'x\u0000‮'.repeat(80) }));
        assert.ok(p.st.error.length <= 120 && /^[\x20-\x7e]*$/.test(p.st.error), 'the error is printable and short');
    }],
    ['minutes from the monotonic clock: the wall clock set back an hour changes nothing, an hour\'s expires shows 10, never below 1; 150 s without an answer is an error', () => {
        const { p, clock, drawn } = page();
        const realNow = Date.now;
        let calls = 0;
        Date.now = () => { calls++; return realNow() - 3600000; };
        try {
            p.event(ev('ready', { url: URL, expires: 3600 }));
            assert.strictEqual(p.minutes(), 10, 'capped at 10');
            p.event(ev('ready', { url: URL, expires: 600 }));
            clock.now += 4.5 * 60000;
            assert.strictEqual(p.minutes(), 6);
            clock.now += 20 * 60000;
            assert.strictEqual(p.minutes(), 1, 'never below 1');
            assert.ok(drawn().texts.some((s) => / in 1 min$/.test(s)));
            p.collecting();
            clock.now += 149000;
            assert.strictEqual(p.state(), 'collecting');
            clock.now += 2000;
            assert.strictEqual(p.state(), 'error');
            assert.strictEqual(p.st.error, 'no answer');
            assert.strictEqual(calls, 0, 'nothing reads the wall clock');
        } finally { Date.now = realNow; }
    }],
    ['client: Collect twice is one connection that asks once; Turn off sends off; close ends it; the helper\'s events pass, others do not', async () => {
        const sock = tmpSock(), evs = [];
        const h = await fakeHelper(sock, (c, m) => { if (m.cmd === 'collect') c.write('junk\n' + JSON.stringify({ ev: 'other' }) + '\n' + JSON.stringify(ev('collecting')) + '\n'); });
        const c = new Client(sock, (e) => evs.push(e));
        try {
            assert.strictEqual(c.collect(), true);
            assert.strictEqual(c.collect(), false, 'one at a time');
            await until(() => evs.length, 2000, 'collecting');
            assert.deepStrictEqual(evs, [ev('collecting')]);
            assert.strictEqual(h.conns.length, 1);
            assert.deepStrictEqual(h.got, [{ cmd: 'collect' }]);
            assert.strictEqual(c.off(), true);
            await until(() => h.got.length === 2, 2000, 'off');
            assert.deepStrictEqual(h.got[1], { cmd: 'off' });
            let closed = false;
            h.conns[0].on('close', () => { closed = true; });
            c.close();
            await until(() => closed, 2000, 'the connection ended');
            assert.strictEqual(c.busy(), false);
            await sleep(50);
            assert.deepStrictEqual(evs, [ev('collecting')], 'a close we asked for says nothing more');
        } finally { h.server.close(); tidy(); }
    }],
    ['client: no socket or nothing listening is missing; a socket it may not open is an error; the helper stopping mid-collect is an error, after its last word it is not', async () => {
        let evs = [];
        let c = new Client(tmpSock(), (e) => evs.push(e));
        c.collect();
        await until(() => evs.length, 2000, 'ENOENT');
        assert.deepStrictEqual(evs, [ev('missing')]);
        // a socket file whose listener died without removing it (SIGKILL): ECONNREFUSED
        const plain = tmpSock();
        require('child_process').spawnSync(process.execPath, ['-e', 'require("net").createServer().listen(process.argv[1], () => process.kill(process.pid, "SIGKILL"))', plain]);
        assert.ok(fs.existsSync(plain), 'the stale socket');
        evs = [];
        c = new Client(plain, (e) => evs.push(e));
        c.collect();
        await until(() => evs.length, 2000, 'ECONNREFUSED');
        assert.deepStrictEqual(evs, [ev('missing')]);
        if (process.getuid() !== 0) {
            const sock = tmpSock(), h = await fakeHelper(sock);
            fs.chmodSync(sock, 0);
            evs = [];
            c = new Client(sock, (e) => evs.push(e));
            c.collect();
            await until(() => evs.length, 2000, 'EACCES');
            assert.deepStrictEqual(evs, [ev('error', { error: 'not allowed to reach the helper' })]);
            h.server.close();
        }
        const sock = tmpSock();
        const h = await fakeHelper(sock, (conn, m) => { if (m.cmd === 'collect') { conn.write(JSON.stringify(ev('collecting')) + '\n'); setTimeout(() => conn.destroy(), 50); } });
        evs = [];
        c = new Client(sock, (e) => evs.push(e));
        c.collect();
        await until(() => evs.length === 2, 2000, 'the helper stopped');
        assert.deepStrictEqual(evs, [ev('collecting'), ev('error', { error: 'the helper stopped' })]);
        h.server.close();
        const sock2 = tmpSock();
        const h2 = await fakeHelper(sock2, (conn, m) => { if (m.cmd === 'collect') conn.end(JSON.stringify(ev('error', { error: 'only the Car Logs app may use this' })) + '\n'); });
        evs = [];
        c = new Client(sock2, (e) => evs.push(e));
        c.collect();
        await until(() => !c.busy(), 2000, 'closed');
        await sleep(50);
        assert.deepStrictEqual(evs, [ev('error', { error: 'only the Car Logs app may use this' })], 'the helper\'s own last word, nothing after');
        h2.server.close();
        tidy();
    }]
];
