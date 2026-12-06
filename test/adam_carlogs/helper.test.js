'use strict';
/* Car Logs' helper (native/adam-carlogs-d/carlogsd.js), Node 8 as on the car, under a harness that does what systemd's
 * Accept=yes socket does: a unix listener that starts one helper process per connection (fake_unit.js) with the
 * connection as its stdin and stdout and the instance name <n>-<pid>-<uid> the test picks. Fakes: a copy of a head
 * unit's files, nft (fake_nft.js), the hotspot on 127.0.0.1, chown recorded.
 * H1-H13 of the plan: the Car Logs uid collects, downloads once, and the helper is gone with nothing left; any other
 * uid, a bad instance or an untrusted registry is refused before any firewall call or file; every way out (the app
 * going mid-collect or while ready, no command, off, an overlong line, SIGTERM) deletes the file and removes the rule;
 * leftovers are cleaned at the next allowed start; no RideTube is needed, and RideTube's rule and files are never
 * touched; a busy nft is retried. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const http = require('http');
const cp = require('child_process');

const FAKE_UNIT = path.join(__dirname, 'fake_unit.js');
const REG = 'var/opt/public/oap/oap_12201/data/apps/';
const APP_UID = 30001;
const RULE = (port) => 'iifname "wlan_bridge" tcp dport ' + port + ' accept comment "adam-carlogs-d"';
const RT_RULE = 'iifname "wlan_bridge" tcp dport 8472 accept comment "jap-ridetube-d-logs"';
const RT_FILE = 'car-logs-20261201-101010.tar.gz';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function mkdirp(d) { if (fs.existsSync(d)) return; mkdirp(path.dirname(d)); fs.mkdirSync(d); }   // Node 8: no recursive mkdir
function put(root, rel, text, mode) { const f = path.join(root, rel); mkdirp(path.dirname(f)); fs.writeFileSync(f, text); if (mode) fs.chmodSync(f, mode); }
async function until(fn, ms, what) {
    const end = Date.now() + (ms || 5000);
    for (;;) {
        const v = fn();
        if (v) return v;
        if (Date.now() > end) throw new Error('timed out waiting for ' + what);
        await sleep(20);
    }
}
function freePort() {
    return new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
}
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };

// a head unit's files: cluster-render's log, an app's log with an e-mail address (redacted), MainApp's registry
function tree(root, userId) {
    put(root, 'var/opt/cluster-render/log/cluster-render.log', '2026-12-06 08:00:02.000 I start: cluster-render 0.4.2, pid 3001\n');
    put(root, 'var/opt/mgu-deploy/state.json', '{"pending":[]}');
    put(root, REG + 'adam_vitals.json', '{"id":"adam_vitals","userId":12252}');
    put(root, 'var/opt/public/oap/oap_12252/data/adam_vitals.log', 'cool-down: engine off 60 s, mail driver@example.com\n');
    if (userId !== null) put(root, REG + 'adam_carlogs.json', JSON.stringify({ id: 'adam_carlogs', userId }));
    put(root, 'proc/uptime', '93.51 140.20\n');
}

/* the harness: o.userId (the registry's, null: none), o.ridetube (plant RideTube's rule and file), o.opts */
async function rig(o) {
    o = o || {};
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'acl-'));
    const root = path.join(base, 'unit'), dir = path.join(base, 'run', 'adam-carlogs-d'), rtDir = path.join(base, 'run', 'jap-ridetube-d');
    mkdirp(dir);
    tree(root, o.userId === undefined ? APP_UID : o.userId);
    const port = await freePort(), nftState = path.join(base, 'nft');
    const x = { base, root, dir, rtDir, port, nftState, conns: [], stderr: '' };
    x.rules = () => { try { return JSON.parse(fs.readFileSync(nftState + '.json', 'utf8')).rules.map((r) => r.text); } catch (e) { return []; } };
    x.setRules = (texts) => fs.writeFileSync(nftState + '.json', JSON.stringify({ next: 10, rules: texts.map((t, i) => ({ h: i + 5, text: t })) }));
    x.nftLog = () => read(nftState + '.log');
    x.files = () => fs.readdirSync(dir).filter((f) => /^car-logs-/.test(f));
    x.chowns = () => read(path.join(base, 'chown.log')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
    if (o.ridetube) {
        x.setRules([RT_RULE]);
        put(rtDir, RT_FILE, 'RideTube\'s file');
    }
    const cfg = { nftState, chownLog: path.join(base, 'chown.log'), ifs: { wlan_bridge: [{ family: 'IPv4', address: '127.0.0.1', internal: false }] },
        opts: Object.assign({ root, logsDir: dir, logsPort: port, logsLocal: true, mgrUid: process.getuid(), mainapps: [], procDir: path.join(base, 'proc'),
            noSetuid: true, logsPollMs: 50, logsRuleMs: 60000, logsDoneMs: 50, remoteRetryMs: 100, firstMs: 3000 }, o.opts || {}) };
    fs.writeFileSync(path.join(base, 'cfg.json'), JSON.stringify(cfg));
    x.sock = path.join(base, 'ctl.sock');
    x.server = net.createServer({ pauseOnConnect: true }, (conn) => {
        const c = x.conns[x.conns.length - 1];
        c.child = cp.spawn(process.execPath, [FAKE_UNIT, c.instance, path.join(base, 'cfg.json')], { stdio: [conn, conn, 'pipe'] });
        conn.destroy();   // the child holds the connection now (systemd's copy closes the same way)
        c.child.stderr.setEncoding('utf8');
        c.child.stderr.on('data', (d) => { c.stderr += d; x.stderr += d; });
        c.child.on('exit', (code, sig) => { c.exit = { code, sig, at: Date.now() }; });
    });
    await new Promise((r) => x.server.listen(x.sock, r));
    // one connection as the app makes it: instance = what systemd would name it; first = the line sent at connect
    x.connect = (instance, first) => new Promise((resolve) => {
        const c = { instance, evs: [], stderr: '', exit: null, child: null, closed: false };
        x.conns.push(c);
        const s = c.sock = net.connect(x.sock);
        let buf = '';
        s.setEncoding('utf8');
        s.on('data', (d) => {
            buf += d;
            let i;
            while ((i = buf.indexOf('\n')) >= 0) { c.evs.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); }
        });
        s.on('error', () => { /* close says */ });
        s.on('close', () => { c.closed = true; });
        c.send = (obj) => s.write((typeof obj === 'string' ? obj : JSON.stringify(obj)) + '\n');
        c.ev = (state) => c.evs.filter((e) => e.state === state).pop();
        c.exited = (ms) => until(() => c.exit, ms || 5000, 'the helper to exit');
        s.on('connect', () => { if (first) c.send(first); resolve(c); });
    });
    x.done = () => {
        x.conns.forEach((c) => { c.sock.destroy(); if (c.child && !c.exit) c.child.kill('SIGKILL'); });
        x.server.close();
        cp.spawnSync('rm', ['-rf', base]);
    };
    return x;
}
function req(port, method, p, token) {
    return new Promise((resolve, reject) => {
        const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: token ? { Authorization: 'Bearer ' + token } : {}, agent: false }, (res) => {
            const parts = [];
            res.on('data', (b) => parts.push(b));
            res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts) }));
        });
        r.on('error', reject);
        r.end();
    });
}
const refused = (port) => req(port, 'GET', '/').then(() => false, (e) => e.code === 'ECONNREFUSED');
function untar(buf, base) {
    const f = path.join(base, 'got.tar.gz'), to = path.join(base, 'x');
    fs.writeFileSync(f, buf);
    mkdirp(to);
    const r = cp.spawnSync('tar', ['-xzf', f, '-C', to], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, 'tar -xzf: ' + r.stderr);
    return cp.spawnSync('sh', ['-c', 'cd "$1" && find . -type f -exec cat {} +', 'sh', to], { encoding: 'utf8' }).stdout +
        cp.spawnSync('find', [to, '-type', 'f'], { encoding: 'utf8' }).stdout;
}
async function readyOf(x, c) {
    const e = await until(() => c.evs.filter((v) => v.state === 'ready' && v.url).pop(), 15000, 'ready with a URL');
    await until(() => x.rules().indexOf(RULE(x.port)) >= 0, 5000, 'the rule');
    return e;
}
const inst = (uid) => '0-4242-' + uid;
// one of the helper's options changed for the next connection
function setOpt(x, k, v) {
    const f = path.join(x.base, 'cfg.json'), cfg = JSON.parse(read(f));
    cfg.opts[k] = v;
    fs.writeFileSync(f, JSON.stringify(cfg));
}

// H1 (and H11, H12): collect, the rule, the file once to the right token, done, the helper gone, nothing left
async function fullFlow(x) {
    const c = await x.connect(inst(APP_UID), { cmd: 'collect' });
    const e = await readyOf(x, c);
    assert.ok(c.ev('collecting'), 'collecting said first: ' + JSON.stringify(c.evs));
    assert.ok(new RegExp('^http://127\\.0\\.0\\.1:' + x.port + '/#[0-9a-f]{32}$').test(e.url), e.url);
    assert.strictEqual(x.files().length, 1, 'one file while ready');
    assert.deepStrictEqual(x.chowns(), [[path.join(x.dir, x.files()[0]), APP_UID, 0]], 'the file handed to the Car Logs uid, as root\'s group');
    const token = /#([0-9a-f]{32})$/.exec(e.url)[1];
    assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', 'f'.repeat(32))).status, 401, 'a wrong token');
    const got = await req(x.port, 'GET', '/car-logs.tar.gz', token);
    assert.strictEqual(got.status, 200);
    const text = untar(got.body, x.base);
    assert.ok(/cool-down: engine off 60 s/.test(text) && /cluster-render 0\.4\.2/.test(text), 'the logs are in it');
    assert.ok(text.indexOf('driver@example.com') < 0 && /\[email\]/.test(text), 'redacted (the shim\'s redactLog ran)');
    assert.ok(/oap_12252\/data\/adam_vitals\.log/.test(text), 'car-logs.sh\'s layout');
    assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', token)).status, 404, 'once only');
    await until(() => c.ev('done'), 5000, 'done');
    const ex = await c.exited(5000);
    assert.strictEqual(ex.code, 0, 'exit 0: ' + c.stderr);
    await until(() => c.closed, 2000, 'the connection closed by the helper');
    assert.deepStrictEqual(x.files(), [], 'no car-logs file left');
    assert.ok(x.rules().indexOf(RULE(x.port)) < 0, 'no rule left: ' + x.rules());
    assert.ok(await refused(x.port), 'nothing listens');
    return c;
}

module.exports = [
    ['H1 + H11: the Car Logs uid collects with no RideTube on the unit: ready, the tagged rule, one download, done, the helper exits, nothing left', async () => {
        const x = await rig();
        try {
            ['var/opt/jap-ridetube-d', REG + 'jap_ridetube.json'].forEach((p) => assert.ok(!fs.existsSync(path.join(x.root, p)), p));
            assert.ok(!fs.existsSync(x.rtDir), 'no /run/jap-ridetube-d');
            await fullFlow(x);
            assert.deepStrictEqual(x.rules(), []);
            assert.ok(/uid 30001 connected/.test(x.stderr), x.stderr);
        } finally { x.done(); }
    }],
    ['H12: RideTube\'s own logs rule and a file in its folder are never touched by a whole collection', async () => {
        const x = await rig({ ridetube: true });
        try {
            await fullFlow(x);
            assert.deepStrictEqual(x.rules(), [RT_RULE], 'RideTube\'s rule kept');
            assert.strictEqual(read(path.join(x.rtDir, RT_FILE)), 'RideTube\'s file');
        } finally { x.done(); }
    }],
    ['H2: another uid is refused before anything happens: one error, the exit, no nft call, no file', async () => {
        const x = await rig();
        try {
            const c = await x.connect(inst(APP_UID + 1), { cmd: 'collect' });
            const ex = await c.exited();
            assert.strictEqual(ex.code, 0);
            assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'error', error: 'only the Car Logs app may use this' }]);
            assert.ok(/refused uid 30002 \(Car Logs is uid 30001\)/.test(c.stderr), c.stderr);
            assert.strictEqual(x.nftLog(), '', 'nft never called');
            assert.deepStrictEqual(fs.readdirSync(x.dir), [], 'no file');
            assert.deepStrictEqual(x.chowns(), []);
        } finally { x.done(); }
    }],
    ['H3: an instance with no uid in systemd\'s form is refused (3-unknown, empty, a-b-c, 1-2-3-4, 1-2-), nft untouched', async () => {
        const x = await rig();
        try {
            for (const i of ['3-unknown', '', 'a-b-c', '1-2-3-4', '1-2-', '0-1-0']) {
                const c = await x.connect(i, { cmd: 'collect' });
                await c.exited();
                assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'error', error: 'the helper could not tell which app asked' }], JSON.stringify(i));
            }
            assert.strictEqual(x.nftLog(), '');
            assert.deepStrictEqual(fs.readdirSync(x.dir), []);
        } finally { x.done(); }
    }],
    ['H4: a registry that cannot be trusted or names no app uid is refused (missing, world-writable, a link at oap_12201, 0, 70000, "12x", MainApp\'s uid, outside MainApp\'s ranges); inside the ranges passes', async () => {
        const mainapp = (base, min, max) => { put(base, 'mainapp/config/base.json', JSON.stringify({ usableUidsAndGids: { min, max } })); return [{ root: path.join(base, 'mainapp'), hmi: 'X' }]; };
        const cases = [
            ['missing', { userId: null }],
            ['world-writable', { userId: APP_UID }, (x) => fs.chmodSync(path.join(x.root, REG, 'adam_carlogs.json'), 0o666)],
            ['a link at oap_12201', { userId: APP_UID }, (x) => {
                const o = path.join(x.root, 'var/opt/public/oap'), real = path.join(x.base, 'elsewhere');
                fs.renameSync(path.join(o, 'oap_12201'), real);
                fs.symlinkSync(real, path.join(o, 'oap_12201'));
            }],
            ['userId 0', { userId: 0 }], ['userId 70000', { userId: 70000 }], ['userId "12x"', { userId: '12x' }],
            ['MainApp\'s own uid', { userId: process.getuid() }],
            ['outside MainApp\'s ranges', { userId: APP_UID }, (x) => setOpt(x, 'mainapps', mainapp(x.base, 40000, 40100))]
        ];
        for (const k of cases) {
            const x = await rig(k[1]);
            try {
                if (k[2]) k[2](x);
                const uid = typeof k[1].userId === 'number' && k[1].userId > 0 ? k[1].userId : APP_UID;
                const c = await x.connect(inst(uid), { cmd: 'collect' });
                await c.exited();
                assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'error', error: 'only the Car Logs app may use this' }], k[0] + ': ' + JSON.stringify(c.evs));
                assert.strictEqual(x.nftLog(), '', k[0] + ': nft called');
            } finally { x.done(); }
        }
        // the control: the same uid inside a planted range is let in (an off right away: off, not an error)
        const x = await rig();
        try {
            setOpt(x, 'mainapps', mainapp(x.base, 30000, 30100));
            const c = await x.connect(inst(APP_UID), { cmd: 'off' });
            await c.exited();
            assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'off' }], JSON.stringify(c.evs) + c.stderr);
        } finally { x.done(); }
    }],
    ['H5: the app going mid-collect (a slow command) kills the collector and everything it ran: no .part, no .tar.gz, the exit', async () => {
        const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'acl-bin-'));
        put(bin, 'ls', '#!/bin/sh\nexec /bin/sleep 29.731\n', 0o755);
        const x = await rig({ opts: { logsPath: bin } });
        const ps = () => cp.spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).stdout.split('\n').filter((l) => l.trim() === '/bin/sleep 29.731');
        try {
            const c = await x.connect(inst(APP_UID), { cmd: 'collect' });
            await until(() => c.ev('collecting'), 5000, 'collecting');
            await until(() => ps().length, 5000, 'the slow command running');
            c.sock.destroy();
            const ex = await c.exited(5000);
            assert.strictEqual(ex.code, 0, c.stderr);
            await until(() => !ps().length, 3000, 'the slow command killed');
            assert.deepStrictEqual(fs.readdirSync(x.dir), [], 'no .part or .tar.gz');
            assert.ok(/logs: off \(turned off\)/.test(c.stderr), c.stderr);
        } finally { x.done(); cp.spawnSync('rm', ['-rf', bin]); }
    }],
    ['H6 (+H12): the app going while ready: the file deleted, the rule removed, the port closed, the exit; RideTube\'s rule and file kept', async () => {
        const x = await rig({ ridetube: true });
        try {
            const c = await x.connect(inst(APP_UID), { cmd: 'collect' });
            await readyOf(x, c);
            c.sock.destroy();
            await c.exited(5000);
            assert.deepStrictEqual(x.files(), []);
            assert.deepStrictEqual(x.rules(), [RT_RULE]);
            assert.ok(await refused(x.port), 'the server is gone');
            assert.strictEqual(read(path.join(x.rtDir, RT_FILE)), 'RideTube\'s file');
        } finally { x.done(); }
    }],
    ['H7: no command within firstMs: the exit, no rule ever inserted, no file', async () => {
        const x = await rig({ opts: { firstMs: 300 } });
        try {
            const c = await x.connect(inst(APP_UID), null);
            const ex = await c.exited(4000);
            assert.strictEqual(ex.code, 0);
            assert.ok(/no command: off/.test(c.stderr), c.stderr);
            assert.ok(x.nftLog().split('\n').every((l) => l.indexOf('insert') < 0), x.nftLog());
            assert.deepStrictEqual(fs.readdirSync(x.dir), []);
        } finally { x.done(); }
    }],
    ['H8: off says off and exits; a 5000-byte line is off and the exit; lines that are no command are ignored', async () => {
        const x = await rig();
        try {
            let c = await x.connect(inst(APP_UID), 'hello there');
            c.send('{"cmd":"nope"}');
            await sleep(300);
            assert.strictEqual(c.exit, null, 'still there after lines that are no command');
            assert.deepStrictEqual(c.evs, []);
            c.send({ cmd: 'off' });
            await c.exited();
            assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'off' }]);
            assert.ok(/ignored a line that is no command/.test(c.stderr), c.stderr);
            c = await x.connect(inst(APP_UID), 'x'.repeat(5000));
            await c.exited();
            assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'off' }], 'the long line');
            c = await x.connect(inst(APP_UID), null);
            c.sock.write('y'.repeat(5000));   // (no newline: still too long)
            await c.exited();
            assert.deepStrictEqual(c.evs, [{ ev: 'carlogs', state: 'off' }], 'the long line with no end');
            assert.deepStrictEqual(fs.readdirSync(x.dir), []);
        } finally { x.done(); }
    }],
    ['H9: SIGTERM while ready: the rule removed, the file deleted, the exit within 4 s', async () => {
        const x = await rig();
        try {
            const c = await x.connect(inst(APP_UID), { cmd: 'collect' });
            await readyOf(x, c);
            const t0 = Date.now();
            c.child.kill('SIGTERM');
            const ex = await c.exited(4000);
            assert.ok(ex.at - t0 < 4000);
            assert.deepStrictEqual(x.files(), []);
            assert.deepStrictEqual(x.rules(), []);
            assert.ok(await refused(x.port));
        } finally { x.done(); }
    }],
    ['H10 (+H12): leftovers (an old car-logs file, a rule tagged adam-carlogs-d) are removed at the next allowed start; RideTube\'s are kept', async () => {
        const x = await rig({ ridetube: true });
        try {
            const old = 'iifname "wlan_bridge" tcp dport 9999 accept comment "adam-carlogs-d"';
            x.setRules([old, RT_RULE]);
            put(x.dir, 'car-logs-20261130-101010.tar.gz', 'old');
            put(x.dir, 'car-logs-20261130-101011.tar.gz.part', 'old');
            const c = await x.connect(inst(APP_UID), null);
            await until(() => x.rules().indexOf(old) < 0, 3000, 'the old rule removed');
            await until(() => !x.files().length, 3000, 'the old files deleted');
            c.send({ cmd: 'off' });
            await c.exited();
            assert.deepStrictEqual(x.rules(), [RT_RULE]);
            assert.strictEqual(read(path.join(x.rtDir, RT_FILE)), 'RideTube\'s file');
        } finally { x.done(); }
    }],
    ['H13: a busy nft at the end is tried again until the rule is gone; past retryMax the helper still exits, saying "rule left"', async () => {
        let x = await rig();
        try {
            let c = await x.connect(inst(APP_UID), { cmd: 'collect' });
            await readyOf(x, c);
            fs.writeFileSync(x.nftState + '.busy', '3');
            c.send({ cmd: 'off' });
            await c.exited(8000);
            assert.deepStrictEqual(x.rules(), [], 'the rule gone after the retries');
            assert.ok(c.stderr.indexOf('rule left') < 0, c.stderr);
            x.done();
            x = await rig({ opts: { retryMax: 2 } });
            c = await x.connect(inst(APP_UID), { cmd: 'collect' });
            await readyOf(x, c);
            fs.writeFileSync(x.nftState + '.busy', '50');
            c.send({ cmd: 'off' });
            const ex = await c.exited(8000);
            assert.strictEqual(ex.code, 0);
            assert.ok(/rule left/.test(c.stderr), c.stderr);
            assert.deepStrictEqual(x.files(), [], 'the file is deleted all the same');
        } finally { x.done(); }
    }]
];
