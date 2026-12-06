'use strict';
/* Collect logs for Claude (the service's carlogs.js, RideTube Plus's cap carlogs), Node 8 as on the car, against fakes:
 * the collector on a copy of a head unit's files (car-logs.sh --local style: car-logs.sh's files and sleep sections; a
 * planted symlink, a hard link, an odd name and the Store's tokens and settings never in the archive; the tree
 * unchanged), the redaction (send_logs' plus MACs; boot_id and uptime_s kept), the size and time caps (a hung command
 * killed and named, the rest still run), and the one-shot share: one tagged rule, the token in the URL fragment, the
 * file once then 404, wrong tokens 401 then 429, off by itself, the file deleted and the rule removed on every way out;
 * then the daemon's collect_logs over ctl.sock (hello's caps, refused while ctl.sock is shared, close at exit). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

const SVC = path.join(__dirname, '..', '..', 'apps', 'ridetube_plus', 'src', 'native', 'jap-ridetube-d');
const CARLOGS = path.join(SVC, 'carlogs.js');
const FAKE_NFT = path.join(SVC, 'test', 'fake_nft.js');
const carlogs = require(CARLOGS);
const { redactLog } = require(path.join(SVC, 'ytd.js'));
const REG = 'var/opt/public/oap/oap_12201/data/apps/';
const RULE = (port) => 'iifname "wlan_bridge" tcp dport ' + port + ' accept comment "jap-ridetube-d-logs"';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function mkdirp(d) { if (fs.existsSync(d)) return; mkdirp(path.dirname(d)); fs.mkdirSync(d); }   // Node 8: no recursive mkdir
function put(root, rel, text, mode) { const f = path.join(root, rel); mkdirp(path.dirname(f)); fs.writeFileSync(f, text); if (mode) fs.chmodSync(f, mode); }
function link(root, rel, target) { const f = path.join(root, rel); mkdirp(path.dirname(f)); fs.symlinkSync(target, f); }
function walk(dir, out) {
    out = out || {};
    fs.readdirSync(dir).forEach((n) => {
        const f = path.join(dir, n), st = fs.lstatSync(f);
        if (st.isDirectory()) walk(f, out);
        else out[f] = st.size + ':' + st.mtime.getTime() + ':' + (st.isSymbolicLink() ? fs.readlinkSync(f) : fs.readFileSync(f).toString('base64'));
    });
    return out;
}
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

/* a head unit's files: car_logs.test.js's and car_logs_sleep.test.js's trees together, and the planted ones */
function proc(root, pid, cmdline, exe, fds) {
    put(root, 'proc/' + pid + '/cmdline', cmdline.join('\0') + '\0');
    link(root, 'proc/' + pid + '/exe', exe);
    mkdirp(path.join(root, 'proc', String(pid), 'fd'));
    Object.keys(fds).forEach((n) => {
        link(root, 'proc/' + pid + '/fd/' + n, fds[n][0]);
        put(root, 'proc/' + pid + '/fdinfo/' + n, 'pos:\t0\nflags:\t' + fds[n][1] + '\nmnt_id:\t31\n');
    });
}
function unitTree() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-unit-'));
    put(root, 'run/cluster-render/status.txt', 'upload: cap 5500 KB/s (ceiling 5500, floor 2000): the ceiling\ntarget panel: slot 0x203 scene 0x1000400 1920x720: shown (us)\n');
    put(root, 'var/opt/cluster-render/log/cluster-render.log', ['2026-11-07 08:00:02.000 I start: cluster-render 0.4.2, pid 3001',
        '2026-11-07 08:00:02.100 I ramses: connected as participant 5000', '2026-11-07 08:00:03.000 I guard: hud idle, holder none',
        '2026-11-07 09:30:13.000 I stopped', '2026-11-07 10:02:40.000 I start: cluster-render 0.4.2, pid 3001', ''].join('\n'));
    put(root, 'var/opt/cluster-render/log/cluster-render.log.1', '2026-11-06 21:00:00.000 I dcsm: Dcsm2 slot 0x203 up\n');
    put(root, 'var/opt/cluster-render/state/guard.txt', 'version 0.3.10\n');
    put(root, 'var/opt/cluster-render/versions/0.3.10/component.json', '{"id":"cluster-render","version":"0.3.10"}');
    put(root, 'var/opt/cluster-render/versions/0.3.10/cluster-render.conf', 'panel_linger_ms = 3000\n');
    link(root, 'var/opt/cluster-render/current', 'versions/0.3.10');
    put(root, 'var/opt/mgu-deploy/state.json', '{"pending":[]}');
    put(root, REG + 'adam_mtrack.json', '{"id":"adam_mtrack","userId":12250}');
    put(root, REG + 'adam_shiftlights.json', '{ "userId" : 12251, "id": "adam_shiftlights" }');
    put(root, REG + 'robertn_store.json', '{"userId":12202}');
    put(root, REG + 'adam_vitals.json', '{"id":"adam_vitals","userId":12252}');
    put(root, 'var/opt/public/oap/oap_12252/data/adam_vitals.log', 'cool-down: engine off 60 s, after-run no reading\n');
    put(root, 'var/opt/public/oap/oap_12252/data/adam_vitals.log.1', 'older\n');
    put(root, 'var/opt/public/oap/oap_12252/data/settings.json', '{"cooldown":true}');
    put(root, 'var/opt/public/oap/oap_12250/data/adam_mtrack.log', 'started: cover off\n');
    put(root, 'var/opt/public/oap/oap_12250/data/mtrack-diag.log', '> {"op":"hello"}\n');
    put(root, 'var/opt/public/oap/oap_12250/data/settings.json', '{"coverOn":false}');
    put(root, 'var/opt/public/oap/oap_12251/data/adam_shiftlights.log.1', '2026-11-06T22:01:00.000Z INFO starting adam_shiftlights 0.4.3\n');
    put(root, 'var/opt/public/oap/oap_12251/data/adam_shiftlights.log', ['2026-11-07T08:00:01.000Z INFO starting adam_shiftlights 0.4.3',
        '2026-11-07T08:00:04.000Z INFO initialized (start reason AUTOSTART)', '2026-11-07T08:10:00.000Z INFO rpm samples/s: 0.0, notified/s 0.0',
        '2026-11-07T09:30:12.000Z INFO shutdown requested by MainApp', '2026-11-07T09:30:12.200Z INFO exit code 0 rss=61MB', ''].join('\n'));
    put(root, 'var/opt/public/oap/oap_12251/data/settings.json', '{"hudOn":true,"clusterOn":false}');
    put(root, 'var/opt/public/oap/oap_12202/data/robertn_store.log', 'store robertn_store v0.9.18 starting\nstore shutting down (SHUTDOWN)\nscreen hidden\n');
    put(root, 'var/opt/public/oap/oap_12202/data/settings.json', '{"secret":"STORE-SETTINGS-NEVER"}');
    put(root, 'var/opt/mgu-updater/credentials/tokens.json', '{"t":"STORE-TOKEN-NEVER"}');
    // the sleep sections' /proc and /sys
    put(root, 'proc/sys/kernel/random/boot_id', '3f1c2b9e-7d4a-4c61-9a0e-5b8f2d6c1e07\n');
    put(root, 'proc/uptime', '93.51 140.20\n');
    put(root, 'sys/power/state', 'freeze mem\n');
    put(root, 'sys/power/mem_sleep', 's2idle [deep]\n');
    put(root, 'sys/power/suspend_stats/success', '4\n');
    put(root, 'sys/power/suspend_stats/fail', '1\n');
    proc(root, 3001, ['/var/opt/cluster-render/current/cluster-render', '-c', '/var/opt/cluster-render/current/cluster-render.conf'],
        '/var/opt/cluster-render/versions/0.4.2/cluster-render',
        { 3: ['/var/opt/cluster-render/log/cluster-render.log', '0102001'], 4: ['socket:[40211]', '02'], 9: ['/var/opt/cluster-render/state/guard.txt', '0100000'] });
    proc(root, 3002, ['node', 'javascript/app.js'], '/usr/bin/node', { 7: ['/var/opt/public/oap/oap_12251/data/settings.json', '0100002'] });
    proc(root, 3003, ['sh', '/var/opt/mgu-updater/versions/0.9.1/supervisor'], '/var/opt/idrive7-renderd/versions/2.1.7/mgu-renderd (deleted)',
        { 5: ['/var/opt/mgu-updater/versions/0.9.1/supervisor (deleted)', '0100000'] });
    proc(root, 3004, ['/usr/bin/HmiMain3D'], '/usr/bin/HmiMain3D', { 1: ['/dev/null', '0100001'] });
    // planted in an app's folder: a link to the Store's tokens, a hard link to the Store's settings, a name that is shell code
    link(root, 'var/opt/public/oap/oap_12250/data/link.log', path.join(root, 'var/opt/mgu-updater/credentials/tokens.json'));
    fs.linkSync(path.join(root, 'var/opt/public/oap/oap_12202/data/settings.json'), path.join(root, 'var/opt/public/oap/oap_12250/data/hard.log'));
    put(root, 'var/opt/public/oap/oap_12250/data/x$(touch PWNED).log', 'odd\n');
    return root;
}

/* the collector as the daemon runs it: a child on its own, one JSON in, one out */
let n = 0;
function collect(root, extra) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-out-'));
    const out = path.join(dir, 'car-logs-20261205-1200' + String(n++ % 100).padStart(2, '0') + '.tar.gz');
    const cfg = Object.assign({ out, root, local: true, trustUid: process.getuid(), known: {}, salt: 'test' }, extra || {});
    const r = spawnSync(process.execPath, [CARLOGS, 'collect'], { input: JSON.stringify(cfg), encoding: 'utf8', cwd: dir, timeout: 30000 });
    const res = JSON.parse(r.stdout.trim().split('\n').pop());
    return { res, out, dir };
}
// a .tar.gz -> {path in it: text}, read with this machine's tar (as the phone's file goes to a computer)
function untar(file) {
    const to = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-x-'));
    const r = spawnSync('tar', ['-xzf', file, '-C', to], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, 'tar -xzf: ' + r.stderr);
    const got = {};
    Object.keys(walk(to)).forEach((f) => { got[path.relative(to, f)] = fs.readFileSync(f, 'utf8'); });
    return got;
}

/* a share with fakes: the unit's firewall (fake_nft.js), the hotspot on 127.0.0.1, the web uid ourselves */
async function rig(extra, hooks) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-share-')), nftState = path.join(dir, 'nft'), port = await freePort();
    const x = { dir, port, evs: [], logs: [], shared: false, chowns: [], ifs: { wlan_bridge: [{ family: 'IPv4', address: '127.0.0.1', internal: false }] } };
    x.rules = () => { try { return JSON.parse(fs.readFileSync(nftState + '.json', 'utf8')).rules.map((r) => r.text); } catch (e) { return []; } };
    x.setRules = (texts) => fs.writeFileSync(nftState + '.json', JSON.stringify({ next: 10, rules: texts.map((t, i) => ({ h: i + 5, text: t })) }));
    x.files = () => fs.readdirSync(dir).filter((f) => /^car-logs-/.test(f));
    x.last = () => x.evs[x.evs.length - 1];
    x.share = new carlogs.Share(Object.assign({ logsDir: dir, logsRoot: unitTree(), logsLocal: true, logsPort: port, logsPollMs: 50, logsRuleMs: 60000,
        logsDoneMs: 50, remoteRetryMs: 100, noSetuid: true, nft: [process.execPath, FAKE_NFT, nftState], interfaces: () => x.ifs }, extra || {}),
    Object.assign({ log: (m) => x.logs.push(m), emit: (e) => x.evs.push(e), shared: () => x.shared, uid: () => process.getuid() || 1,
        known: () => ({ secrets: ['SECRET-ACCOUNT-TOKEN'] }), cacheDir: null, trustUid: process.getuid() }, hooks || {}));
    return x;
}
// not root: chown is recorded, not done (what root would hand the web uid)
async function withChown(x, fn) {
    const real = fs.chownSync;
    fs.chownSync = (p, u, g) => { x.chowns.push([p, u, g]); };
    try { return await fn(); } finally { fs.chownSync = real; }
}
async function ready(x) {
    x.share.set(true);
    const e = await until(() => x.evs.filter((v) => v.state === 'ready' && v.url).pop(), 15000, 'ready with a URL');
    await until(() => x.rules().indexOf(RULE(x.port)) >= 0, 5000, 'the rule');
    return /#([0-9a-f]{32})$/.exec(e.url)[1];
}
function req(port, method, p, token, headers) {
    return new Promise((resolve, reject) => {
        const h = Object.assign({}, token ? { Authorization: 'Bearer ' + token } : {}, headers || {});
        const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: h, agent: false }, (res) => {
            const parts = [];
            res.on('data', (c) => parts.push(c));
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
        });
        r.on('error', reject);
        r.end();
    });
}
const refused = (port) => req(port, 'GET', '/').then(() => false, (e) => e.code === 'ECONNREFUSED');

module.exports = [
    ['carlogs collect: car-logs.sh\'s files, the apps\' logs and settings, the Store\'s logs; never the Store\'s settings or tokens, a link, a hard link or an odd name; the tree unchanged', () => {
        const root = unitTree(), before = walk(root), c = collect(root);
        assert.ok(c.res.ok, JSON.stringify(c.res));
        assert.deepStrictEqual(walk(root), before, 'the unit tree changed');
        assert.deepStrictEqual(fs.readdirSync(c.dir), [path.basename(c.out)], 'one .tar.gz, no .part left, nothing run from a name');
        assert.strictEqual(fs.statSync(c.out).mode & 0o777, 0o600, 'root\'s own until it is served');
        const got = untar(c.out), base = path.basename(c.out).replace(/\.tar\.gz$/, '') + '/';
        ['/run/cluster-render/status.txt', '/var/opt/cluster-render/log/cluster-render.log', '/var/opt/cluster-render/log/cluster-render.log.1',
            '/var/opt/cluster-render/state/guard.txt', '/var/opt/cluster-render/current/component.json', '/var/opt/cluster-render/current/cluster-render.conf',
            '/var/opt/mgu-deploy/state.json', '/var/opt/public/oap/oap_12201/data/apps/adam_mtrack.json', '/var/opt/public/oap/oap_12250/data/adam_mtrack.log',
            '/var/opt/public/oap/oap_12250/data/mtrack-diag.log', '/var/opt/public/oap/oap_12250/data/settings.json',
            '/var/opt/public/oap/oap_12251/data/adam_shiftlights.log', '/var/opt/public/oap/oap_12251/data/settings.json',
            '/var/opt/public/oap/oap_12202/data/robertn_store.log', '/var/opt/public/oap/oap_12201/data/apps/adam_vitals.json',
            '/var/opt/public/oap/oap_12252/data/adam_vitals.log', '/var/opt/public/oap/oap_12252/data/adam_vitals.log.1',
            '/var/opt/public/oap/oap_12252/data/settings.json'].forEach((f) => assert.ok(got[base + 'files' + f] !== undefined, f + ' not collected: ' + Object.keys(got).join(' ')));
        assert.ok(/0\.3\.10/.test(got[base + 'files/var/opt/cluster-render/current/component.json']), 'the version through the current symlink');
        const all = Object.keys(got).map((k) => k + '\n' + got[k]).join('\n');
        ['STORE-SETTINGS-NEVER', 'STORE-TOKEN-NEVER', 'oap_12202/data/settings.json', 'credentials', 'PWNED'].forEach((s) => {
            assert.ok(Object.keys(got).every((k) => k.indexOf(s) < 0), s + ' in the archive\'s names');
        });
        assert.ok(all.indexOf('STORE-SETTINGS-NEVER') < 0 && all.indexOf('STORE-TOKEN-NEVER') < 0, 'the Store\'s settings or tokens in the archive');
        assert.ok(Object.keys(got).every((k) => !/link\.log|hard\.log|touch/.test(k)), 'a planted file collected: ' + Object.keys(got).join(' '));
        const cmds = got[base + 'commands.txt'];
        assert.ok(/link\.log: a symlink/.test(cmds) && /hard\.log: a hard link/.test(cmds) && /touch PWNED\)\.log: not a plain name/.test(cmds), 'each planted file named, with why: ' + cmds.slice(0, 600));
        assert.ok(/===== cluster-render folders/.test(cmds) && /===== app registry\n[^=]*adam_mtrack\.json/.test(cmds) && /===== mapping guard and display link\nversion 0\.3\.10\n.*dcsm: Dcsm2.*\n.*guard: hud idle/.test(cmds), cmds);
        assert.ok(got[base + 'files.txt'].split('\n').indexOf('/var/opt/public/oap/oap_12250/data/adam_mtrack.log') >= 0, 'files.txt lists what was collected');
        assert.ok(cmds.indexOf('===== uptime') < 0 && cmds.indexOf('===== journal') < 0, 'local: the unit\'s own commands left out');
        // the Store's settings under one name again (the planted hard link gone, which the hard-link check alone would stop)
        fs.unlinkSync(path.join(root, 'var/opt/public/oap/oap_12250/data/hard.log'));
        const again = untar(collect(root).out);
        assert.ok(Object.keys(again).every((k) => k.indexOf('oap_12202/data/settings.json') < 0) &&
            Object.keys(again).every((k) => again[k].indexOf('STORE-SETTINGS-NEVER') < 0), 'the Store\'s settings, one name only: never');
    }],
    ['carlogs collect: the head-unit sleep sections (boot id, uptime, suspend counters, files open on /var/opt from /proc, lifecycle lines), as car_logs_sleep', () => {
        const c = collect(unitTree()), got = untar(c.out);
        const cmds = got[Object.keys(got).filter((k) => /commands\.txt$/.test(k))[0]];
        assert.ok(/\nboot_id 3f1c2b9e-7d4a-4c61-9a0e-5b8f2d6c1e07\n/.test(cmds) && /\nuptime_s 93\.51\n/.test(cmds), 'boot id and uptime, whole: ' + cmds);
        assert.ok(/\n\/sys\/power\/mem_sleep: s2idle \[deep\] \n/.test(cmds) && /\n\/sys\/power\/suspend_stats\/success: 4 \n/.test(cmds) &&
            /\n\/sys\/power\/suspend_stats\/fail: 1 \n/.test(cmds), 'power: ' + cmds);
        assert.ok(cmds.indexOf('pid 3001 fd 3 WRITE /var/opt/cluster-render/log/cluster-render.log [/var/opt/cluster-render/current/cluster-render -c ') >= 0, 'the writer: ' + cmds);
        assert.ok(cmds.indexOf('pid 3001 fd 9 read /var/opt/cluster-render/state/guard.txt') >= 0, 'a read');
        assert.ok(cmds.indexOf('pid 3002 fd 7 WRITE /var/opt/public/oap/oap_12251/data/settings.json [node javascript/app.js') >= 0, 'read and write');
        assert.ok(cmds.indexOf('pid 3003 fd 5 read DELETED /var/opt/mgu-updater/versions/0.9.1/supervisor (deleted)') >= 0, 'deleted');
        assert.ok(cmds.indexOf('pid 3003 exe DELETED /var/opt/idrive7-renderd/versions/2.1.7/mgu-renderd (deleted)') >= 0, 'a deleted program');
        assert.ok(cmds.indexOf('pid 3004') < 0 && cmds.indexOf('socket:[40211]') < 0 && /\n5 open on \/var\/opt\n/.test(cmds), 'only /var/opt, counted: ' + cmds);
        ['starting adam_shiftlights 0.4.3', 'initialized (start reason AUTOSTART)', 'shutdown requested by MainApp', 'exit code 0 rss=61MB',
            'store shutting down (SHUTDOWN)'].forEach((s) => assert.ok(cmds.indexOf(s) >= 0, s));
        assert.ok(cmds.indexOf('rpm samples/s') < 0 && cmds.indexOf('screen hidden') < 0, 'only lifecycle lines');
        assert.ok(cmds.indexOf('-- /var/opt/public/oap/oap_12251/data/adam_shiftlights.log.1') < cmds.indexOf('-- /var/opt/public/oap/oap_12251/data/adam_shiftlights.log\n'), 'the .1 first');
        assert.ok(/-- \/var\/opt\/public\/oap\/oap_12250\/data\/link\.log\n\(a symlink\)/.test(cmds), 'a link is named, never read through');
        const cr = cmds.split('===== head-unit sleep: cluster-render starts and stops')[1] || '';
        assert.ok(/start: cluster-render 0\.4\.2, pid 3001\n.*I stopped\n.*start: cluster-render 0\.4\.2, pid 3001/.test(cr) && cr.indexOf('ramses') < 0, 'start / stop only: ' + cr);
        // an empty tree: still one archive (0 open on /var/opt, an empty boot id)
        const e = collect(fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-empty-')));
        const eg = untar(e.out), ec = eg[Object.keys(eg).filter((k) => /commands\.txt$/.test(k))[0]];
        assert.ok(e.res.ok && e.res.files === 0 && /\n0 open on \/var\/opt\n/.test(ec) && /\nboot_id \n/.test(ec), ec);
    }],
    ['carlogs collect: a registry an app could have planted (world-writable, or MainApp\'s folder a link) is not trusted; an app naming the Store\'s folder gets nothing', () => {
        const root = unitTree();
        fs.chmodSync(path.join(root, REG + 'adam_vitals.json'), 0o666);
        fs.writeFileSync(path.join(root, REG + 'adam_mtrack.json'), '{"id":"adam_mtrack","userId":12202}');
        const c = collect(root), got = untar(c.out), names = Object.keys(got).join(' ');
        const cmds = got[Object.keys(got).filter((k) => /commands\.txt$/.test(k))[0]];
        assert.ok(names.indexOf('oap_12252') < 0 && /adam_vitals\.json: not MainApp's registry/.test(cmds), 'a world-writable registry entry: ' + names);
        assert.ok(names.indexOf('STORE-SETTINGS') < 0 && Object.keys(got).every((k) => k.indexOf('oap_12202/data/settings.json') < 0) &&
            /oap_12202: adam_mtrack named the Store's folder/.test(cmds), 'the Store\'s settings never, even when an app names its folder');
        assert.ok(names.indexOf('oap_12202/data/robertn_store.log') >= 0, 'the Store\'s own log still');
        // MainApp's whole folder swapped for a link: nothing from the registry
        const r2 = unitTree(), real = path.join(r2, 'var/opt/public/oap/oap_12201');
        fs.renameSync(real, real + '.moved');
        fs.symlinkSync(real + '.moved', real);
        const g2 = untar(collect(r2).out);
        assert.ok(Object.keys(g2).every((k) => !/oap_122(01|50|51|52)/.test(k)), 'a linked registry: ' + Object.keys(g2).join(' '));
        // an app's folder turned into a link to the Store's after it was looked at (a race the app could run): the
        // kernel's name for the open file gives it away (Linux only: /proc; the Mac has none)
        if (fs.existsSync('/proc/self/fd')) {
            const d = path.join(r2, 'var/opt/public/oap/oap_12250/data');
            assert.ok(carlogs.readPlain(d + '/settings.json', 1000, { dir: d, ok: true }).buf, 'its own folder: read');
            fs.unlinkSync(d + '/hard.log');   // (the Store's settings one name again: the hard-link check would catch it first)
            fs.renameSync(d, d + '.real');
            fs.symlinkSync(path.join(r2, 'var/opt/public/oap/oap_12202/data'), d);
            assert.deepStrictEqual(carlogs.readPlain(d + '/settings.json', 1000, { dir: d, ok: true }), { error: 'its folder is a link' });
        }
    }],
    ['carlogs redaction: tokens, the account\'s secrets, public addresses, MACs, VINs, e-mails, ids masked; private addresses, boot_id and uptime_s kept', () => {
        const red = (t, k) => carlogs.redact(t, (s) => redactLog(s, k || {}, 'salt', '/var/opt/jap-ridetube-d/cache'));
        const out = red(['boot_id 3f1c2b9e-7d4a-4c61-9a0e-5b8f2d6c1e07', 'uptime_s 93.51', 'wifi aa:bb:cc:dd:ee:ff bt 00-1A-2B-3C-4D-5E',
            'from 8.8.8.8 to 172.16.222.97 and 169.254.12.3', 'Authorization: Bearer abcdefghijklmnop', 'refresh_token=1//0abcdefghijklmnopqrstuvwxyz',
            'mail adam@example.com vin WBA12345678901234', 'open /var/opt/jap-ridetube-d/cache/dQw4w9WgXcQ/audio.m4a', 'my SECRET-ACCOUNT-TOKEN here'].join('\n'),
        { secrets: ['SECRET-ACCOUNT-TOKEN'] }).split('\n');
        assert.deepStrictEqual(out.slice(0, 2), ['boot_id 3f1c2b9e-7d4a-4c61-9a0e-5b8f2d6c1e07', 'uptime_s 93.51'], 'the sleep sections\' lines whole');
        assert.strictEqual(out[2], 'wifi [mac] bt [mac]');
        assert.strictEqual(out[3], 'from [ip] to 172.16.222.97 and 169.254.12.3', 'public masked, the car\'s own kept');
        assert.ok(out[4].indexOf('abcdefghijklmnop') < 0 && out[5].indexOf('abcdefghijklmnopqrstuvwxyz') < 0, out.slice(4, 6).join(' | '));
        assert.strictEqual(out[6], 'mail [email] vin [vin]');
        assert.ok(out[7].indexOf('dQw4w9WgXcQ') < 0 && /cache\/v#[0-9a-f]{4}\/audio\.m4a/.test(out[7]), out[7]);
        assert.strictEqual(out[8], 'my [secret] here');
        // through the collector: a log with them, the known secrets from the daemon
        const root = unitTree();
        fs.writeFileSync(path.join(root, 'var/opt/public/oap/oap_12250/data/adam_mtrack.log'), 'peer 8.8.4.4 mac 0a:1b:2c:3d:4e:5f token SECRET-ACCOUNT-TOKEN\n');
        const got = untar(collect(root, { known: { secrets: ['SECRET-ACCOUNT-TOKEN'] } }).out);
        const log = got[Object.keys(got).filter((k) => /adam_mtrack\.log$/.test(k))[0]];
        assert.strictEqual(log, 'peer [ip] mac [mac] token [secret]\n');
    }],
    ['carlogs caps: a file keeps its newest bytes, the archive stops at its cap (named), a hung command is killed and named while the rest run, the whole run ends at its budget', () => {
        assert.deepStrictEqual([carlogs.FILE_MAX, carlogs.TOTAL_MAX], [4 << 20, 24 << 20], 'the car\'s caps: 4 MiB a file, 24 MiB in all');
        const root = unitTree();
        fs.writeFileSync(path.join(root, 'var/opt/cluster-render/log/cluster-render.log'), 'x'.repeat(5000) + '\nNEWEST LINE\n');
        let got = untar(collect(root, { fileMax: 1000 }).out);
        const k = Object.keys(got).filter((x) => /cluster-render\.log$/.test(x))[0];
        assert.ok(got[k].length === 1000 && /NEWEST LINE\n$/.test(got[k]), 'the newest 1000 bytes: ' + got[k].length);
        assert.ok(/cluster-render\.log \(its newest 1000 of 5013 bytes\)/.test(got[Object.keys(got).filter((x) => /files\.txt$/.test(x))[0]]), 'said in files.txt');
        got = untar(collect(root, { totalMax: 3000 }).out);
        const cmds = got[Object.keys(got).filter((x) => /commands\.txt$/.test(x))[0]];
        assert.ok(/cluster-render\.log: the archive is full \(3000 bytes of files\)/.test(cmds), 'what did not fit is named: ' + cmds.slice(0, 400));
        assert.ok(Object.keys(got).filter((x) => /\/files\//.test(x)).map((x) => got[x].length).reduce((a, b) => a + b, 0) <= 3000, 'within the cap');
        // the unit's commands against fakes (first on PATH): journalctl -b hangs, everything else answers
        // each fake writes down how it was called: what ran on the "car" is checked against a read-only list below
        const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-bin-')), calls = path.join(bin, 'calls.log');
        const fake = (name, body) => fs.writeFileSync(path.join(bin, name), '#!/bin/sh\necho "' + name + ' $*" >> "' + calls + '"\n' + body + '\n', { mode: 0o755 });
        fake('ls', 'exec /bin/ls "$@"');
        fake('uptime', 'echo " 12:00:00 up 1 day, 2:03, load average: 0.52"');
        fake('systemctl', 'case "$1" in status) i=0; while [ $i -lt 200 ]; do echo "status line $i"; i=$((i+1)); done;; show) echo ActiveState=active;; --failed) echo "0 loaded units listed";; ' +
            'list-unit-files) printf "nsm-shutdown.service enabled\\nsystemd-suspend.service static\\nfoo.service enabled\\nvar-opt-ro-force-final.service static\\n";; cat) echo "# unit $2";; esac');
        fake('journalctl', 'case "$*" in *-b*) exec sleep 60;; *list-boots*) echo " 0 abc Sat";; *"-u cluster-render"*) echo "cr journal line";; ' +
            '*) echo "x mainapp: started"; echo "x unrelated line"; echo "x OAP app adam_mtrack";; esac');
        fake('ps', 'echo "  PID CMD"; echo "  10 /usr/bin/node javascript/app.js"; echo "  11 /bin/sshd"');
        fake('df', 'echo "/dev/x 1G 1M 1G 1% /var/opt"');
        fake('dmesg', 'echo "PM: suspend entry (s2idle)"; echo "usb 1-1: new device"');
        fake('pidof', 'echo 3001');
        fs.writeFileSync(path.join(root, 'proc/mounts'), '/dev/mmc /var/opt ext4 rw 0 0\n/dev/root / ext4 ro 0 0\n');
        fs.writeFileSync(path.join(root, 'proc/cmdline'), 'quiet hwvariant=MGU22 root=/dev/x\n');
        const t0 = Date.now();
        const u = collect(root, { local: false, path: bin + ':/usr/bin:/bin', probeMs: 1500, budgetMs: 20000 });
        assert.ok(u.res.ok && Date.now() - t0 < 15000, 'done well before the hung command\'s 60 s: ' + (Date.now() - t0) + ' ms');
        const ug = untar(u.out), uc = ug[Object.keys(ug).filter((x) => /commands\.txt$/.test(x))[0]];
        assert.ok(/===== head-unit sleep: lifecycle lines in this boot's journal\n\(killed after 2 s\)\n/.test(uc), 'the hung one killed and named: ' + uc);
        assert.ok(/===== head-unit sleep: failed units\n0 loaded units listed\n/.test(uc) && /# unit nsm-shutdown\.service\n# unit var-opt-ro-force-final\.service\n/.test(uc) &&
            uc.indexOf('# unit systemd-suspend') < 0 && uc.indexOf('# unit foo') < 0, 'the sections after it still ran: ' + uc);
        assert.ok(/===== systemctl status cluster-render\n(status line \d+\n){80}\n=/.test(uc), 'head -n 80');
        assert.ok(/===== journal: apps and the renderer \(last 6000 lines, filtered\)\nx mainapp: started\nx OAP app adam_mtrack\n\n=/.test(uc), 'grep -i, in order');
        assert.ok(/===== processes\n  10 \/usr\/bin\/node javascript\/app\.js\n\n=/.test(uc) && /hwvariant=MGU22\n/.test(uc) && /\n\/dev\/mmc \/var\/opt ext4 rw 0 0\n/.test(uc), uc);
        assert.ok(/===== head-unit sleep: kernel power lines since this boot\nPM: suspend entry \(s2idle\)\n\n=/.test(uc) && /===== head-unit sleep: renderer processes\n3001\n/.test(uc), uc);
        const READ_ONLY = [/^uptime $/, /^systemctl status cluster-render\.service cluster-render\.socket --no-pager -l$/, /^systemctl show cluster-render\.service( -p \w+){5}$/,
            /^systemctl --failed --no-pager$/, /^systemctl list-unit-files --no-pager --no-legend$/, /^systemctl cat [\w@.:-]+$/,
            /^journalctl (-u cluster-render --no-pager -o short-iso|--no-pager -o short-iso -n 6000|--list-boots --no-pager|-b --no-pager -o short-iso)$/,
            /^ps -ef$/, /^ps $/, /^df -h \S+\/var\/opt$/, /^dmesg $/, /^pidof cluster-render mgu-renderd mgu-render$/, /^ls -la( \S+)+$/];
        const ran = fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean);
        assert.ok(ran.length >= 15, 'the unit\'s commands ran: ' + ran.join(' / '));
        assert.deepStrictEqual(ran.filter((l) => !READ_ONLY.some((re) => re.test(l))), [], 'only read-only calls');
        assert.ok(ran.every((l) => !/^cluster-render|restart|reload|enable|disable|--vacuum|--rotate|--flush|^systemctl (start|stop|kill)/.test(l)), 'never cluster-render status, never a change');
        // the budget: every journalctl hangs and the whole run gets 2 s: the running ones killed, the rest not run, still one archive
        fake('journalctl', 'exec sleep 60');
        const t1 = Date.now(), b = collect(root, { local: false, path: bin + ':/usr/bin:/bin', probeMs: 30000, budgetMs: 2000 });
        assert.ok(b.res.ok && Date.now() - t1 < 10000, 'within the budget: ' + (Date.now() - t1) + ' ms');
        const bc = untar(b.out);
        const bt = bc[Object.keys(bc).filter((x) => /commands\.txt$/.test(x))[0]];
        assert.ok(/\(killed: the collection's time was up\)/.test(bt) && /\(not run: the collection's time was up\)/.test(bt), bt);
    }],
    ['carlogs collect: everything it can run on the car is a read-only command without a shell (never cluster-render status, no restart, stop, kill, rm, mount or write)', () => {
        const src = fs.readFileSync(CARLOGS, 'utf8'), coll = src.slice(src.indexOf('/* ---- the collector'), src.indexOf('/* ---- the server'));
        const names = [];
        coll.replace(/(?:\bsh\(|run\(env, )'([^']+)'/g, (m, n) => { names.push(n); return m; });
        assert.deepStrictEqual(Array.from(new Set(names)).sort(), ['df', 'dmesg', 'journalctl', 'ls', 'pidof', 'ps', 'systemctl', 'uptime'], 'the commands: ' + names);
        ['restart', 'stop', 'start', 'kill', 'reload', 'enable', 'disable', 'mask', 'isolate', '--vacuum-size', '--rotate', '--flush', '-c']
            .forEach((a) => assert.ok(coll.indexOf("'" + a + "'") < 0, 'an argument that changes something: ' + a));
        assert.ok(!/\bcp\.(exec|execSync|execFile|execFileSync|spawnSync)\(|shell:\s*true|'(sh|bash|rm|mount|reboot|nft|tee|cp|mv)'/.test(coll) && /cp\.spawn\(cmd, args/.test(coll), 'cp.spawn of the command itself: no shell, no change');
        assert.ok(!/writeFile|appendFile|unlinkSync|renameSync|chmod|chown|mkdir/.test(coll.replace(/function writeTarGz[\s\S]*?\n}\n/, '').replace(/async function collect[\s\S]*?\n}\n/, '')),
            'the collector writes only its own archive (writeTarGz, collect)');
    }],
    ['carlogs share: a 128-bit token in the URL fragment, its own tagged rule, the file 0400 to the web uid; the right token downloads it once, then 404; done, the file deleted, the rule removed', async () => {
        const x = await rig({ logsDoneMs: 1500 });
        await withChown(x, async () => {
            x.setRules(['iifname "wlan_bridge" tcp dport 8471 accept comment "jap-ridetube-d-remote"']);   // the phone remote's: never touched
            const token = await ready(x);
            const e = x.evs.filter((v) => v.state === 'ready' && v.url).pop();
            assert.ok(new RegExp('^http://127\\.0\\.0\\.1:' + x.port + '/#[0-9a-f]{32}$').test(e.url) && e.url.length <= 62, e.url);
            assert.ok(e.expires > 590 && e.expires <= 600 && e.size > 0 && e.files > 10, JSON.stringify(e));
            assert.deepStrictEqual(x.evs.map((v) => v.state).slice(0, 2), ['collecting', 'ready'], 'collecting first');
            assert.deepStrictEqual(x.rules().sort(), [RULE(x.port), 'iifname "wlan_bridge" tcp dport 8471 accept comment "jap-ridetube-d-remote"'].sort());
            const f = path.join(x.dir, x.files()[0]);
            assert.deepStrictEqual([x.files().length, fs.statSync(f).mode & 0o777, x.chowns], [1, 0o400, [[f, process.getuid() || 1, 0]]], 'one file, 0400, handed to the web uid');
            const page = await req(x.port, 'GET', '/');
            assert.ok(page.status === 200 && /Car logs for Claude/.test(page.body) && page.body.indexOf(token) < 0 && !/(src|href)="?https?:/.test(page.body), 'the page, no token, no external assets');
            assert.ok(/script-src 'sha256-[A-Za-z0-9+/=]+'/.test(page.headers['content-security-policy']) && page.headers['cache-control'] === 'no-store', 'CSP, no-store');
            assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz')).status, 401, 'no token');
            assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', 'f'.repeat(32))).status, 401, 'a wrong one');
            assert.strictEqual((await req(x.port, 'GET', '/' + x.files()[0], token)).status, 404, 'one URL only');
            assert.strictEqual((await req(x.port, 'POST', '/car-logs.tar.gz', token)).status, 405, 'GET only');
            const got = await req(x.port, 'GET', '/car-logs.tar.gz', token);
            assert.strictEqual(got.status, 200);
            assert.ok(/^attachment; filename="car-logs-\d{8}-\d{6}\.tar\.gz"$/.test(got.headers['content-disposition']) && got.headers['content-type'] === 'application/gzip', JSON.stringify(got.headers));
            const tar = zlib.gunzipSync(got.body).toString('latin1');
            assert.ok(tar.slice(257, 262) === 'ustar' && /commands\.txt/.test(tar) && tar.indexOf('STORE-TOKEN-NEVER') < 0, 'a tar.gz of the logs');
            const again = await req(x.port, 'GET', '/car-logs.tar.gz', token);
            assert.ok(again.status === 404 && /Already downloaded/.test(again.body), 'once: ' + again.status + ' ' + again.body);
            await until(() => x.last().state === 'done' && x.files().length === 0 && x.rules().length === 1, 5000, 'done, the file gone, our rule gone');
            assert.deepStrictEqual(x.rules(), ['iifname "wlan_bridge" tcp dport 8471 accept comment "jap-ridetube-d-remote"'], 'the phone remote\'s rule kept');
            await until(() => refused(x.port), 3000, 'nothing listens');
            assert.ok(x.logs.indexOf('logs: downloaded') >= 0 && x.logs.indexOf('logs: off (downloaded)') >= 0, x.logs.join('\n'));
        });
    }],
    ['carlogs share: wrong tokens 401, then 429 for the eleventh, while the right one still passes; one download at a time', async () => {
        const x = await rig({ logsDoneMs: 60000 });
        await withChown(x, async () => {
            const token = await ready(x);
            for (let i = 0; i < 10; i++) assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', (i + 'f').repeat(16))).status, 401, 'wrong ' + i);
            assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', 'a'.repeat(32))).status, 429, 'locked out');
            assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz')).status, 429, 'locked out without a token too');
            const ok = await req(x.port, 'GET', '/car-logs.tar.gz', token);
            assert.strictEqual(ok.status, 200, 'the right token always passes');
            x.share.set(false);
            await until(() => x.files().length === 0 && x.rules().length === 0, 5000, 'off');
        });
    }],
    ['carlogs share: off by itself 10 minutes after it is ready (here 0.6 s): the file deleted, the rule removed, the server gone', async () => {
        const x = await rig({ logsMs: 600 });
        await withChown(x, async () => {
            await ready(x);
            await until(() => x.last().state === 'off', 5000, 'off');
            await until(() => x.files().length === 0 && x.rules().length === 0, 5000, 'cleaned');
            assert.ok(x.logs.indexOf('logs: off (time is up)') >= 0 && await refused(x.port), x.logs.join('\n'));
            assert.deepStrictEqual(carlogs.Share.prototype.state.call({ job: null, run: null, last: { state: 'off' } }), { ev: 'carlogs', state: 'off' });
        });
    }],
    ['carlogs share: no hotspot address yet: ready without a URL and the file kept; the address comes: the URL and the rule', async () => {
        const x = await rig();
        await withChown(x, async () => {
            x.ifs = {};
            x.share.set(true);
            const e = await until(() => x.evs.filter((v) => v.state === 'ready').pop(), 15000, 'ready');
            assert.ok(e.url === null && e.expires > 590 && x.files().length === 1 && x.rules().length === 0, JSON.stringify(e));
            x.ifs = { wlan_bridge: [{ family: 'IPv4', address: '127.0.0.1', internal: false }] };
            await until(() => x.evs.filter((v) => v.state === 'ready' && v.url).pop(), 5000, 'the URL');
            await until(() => x.rules().length === 1, 5000, 'the rule');
            x.share.close();
            await until(() => x.files().length === 0 && x.rules().length === 0, 5000, 'close: everything gone');
        });
    }],
    ['carlogs share: refused while ctl.sock is open to every app or with no web uid; a failing or slow collector: an error, nothing left behind', async () => {
        const x = await rig();
        x.shared = true;
        x.share.set(true);
        assert.deepStrictEqual(x.last(), { ev: 'carlogs', state: 'error', error: 'the control socket is open to every app' });
        assert.ok(x.files().length === 0 && x.share.job === null, 'nothing started');
        x.shared = false;
        const y = await rig({}, { uid: () => { throw new Error('no web uid on the car (see the log)'); } });
        y.share.set(true);
        assert.deepStrictEqual(y.last(), { ev: 'carlogs', state: 'error', error: 'no web uid on the car (see the log)' });
        const z = await rig({ logsCollectCmd: [process.execPath, '-e', 'process.stdout.write(JSON.stringify({ error: "boom" }) + "\\n")'] });
        z.share.set(true);
        await until(() => z.last().state === 'error', 5000, 'the error');
        assert.deepStrictEqual(z.last(), { ev: 'carlogs', state: 'error', error: 'boom' });
        const w = await rig({ logsCollectMs: 1000, logsCollectCmd: [process.execPath, '-e', 'setTimeout(function () {}, 60000)'] });
        w.share.set(true);
        assert.strictEqual(w.last().state, 'collecting');
        w.share.set(true);
        assert.strictEqual(w.evs.filter((v) => v.state === 'collecting').length, 2, 'one at a time: asked again, only the state');
        await until(() => w.last().state === 'error', 5000, 'too slow');
        assert.deepStrictEqual([w.last().error, w.files(), w.rules()], ['it took longer than 1 s', [], []]);
    }],
    ['carlogs share: every way out removes the rule and deletes the file (off, close, the server dying, off while collecting, a new collect); start removes what an earlier run left', async () => {
        const x = await rig({ logsDoneMs: 60000 });
        await withChown(x, async () => {
            // a new collect while ready: a new token, the old file gone, the old token refused
            const t1 = await ready(x), f1 = x.files()[0];
            await sleep(1100);   // (a new file name: the names go by the second)
            x.evs.length = 0;
            const t2 = await ready(x);
            assert.ok(t1 !== t2 && x.files().length === 1 && x.files()[0] !== f1, 'replaced');
            assert.strictEqual((await req(x.port, 'GET', '/car-logs.tar.gz', t1)).status, 401, 'the old token dead');
            // off from the app
            x.share.set(false);
            await until(() => x.files().length === 0 && x.rules().length === 0 && x.last().state === 'off', 5000, 'off');
            // the server dying
            await ready(x);
            x.share.run.child.kill('SIGKILL');
            await until(() => x.last().state === 'error' && x.files().length === 0 && x.rules().length === 0, 5000, 'the server died');
            assert.strictEqual(x.last().error, 'the server stopped');
            // close (the daemon's exit)
            await ready(x);
            await x.share.close();
            await until(() => x.files().length === 0 && x.rules().length === 0, 5000, 'close');
            assert.ok(await refused(x.port), 'nothing listens after close');
        });
        // off while collecting: the collector killed, nothing in the folder
        const y = await rig({ logsCollectCmd: [process.execPath, '-e', 'setTimeout(function () {}, 60000)'] });
        y.share.set(true);
        y.share.set(false);
        await until(() => y.last().state === 'off', 3000, 'off');
        assert.deepStrictEqual([y.share.job, y.files()], [null, []]);
        // start: a tagged rule and a file an earlier run left go; the phone remote's rule and other files stay
        const z = await rig();
        z.setRules([RULE(z.port), 'iifname "wlan_bridge" tcp dport 8471 accept comment "jap-ridetube-d-remote"', 'iifname "usb0" accept']);
        fs.writeFileSync(path.join(z.dir, 'car-logs-20261201-101010.tar.gz'), 'old');
        fs.writeFileSync(path.join(z.dir, 'car-logs-20261201-101011.tar.gz.part'), 'old');
        fs.writeFileSync(path.join(z.dir, 'ctl.sock.other'), 'keep');
        await z.share.cleanup();
        await until(() => z.rules().length === 2, 3000, 'ours removed');
        assert.deepStrictEqual(z.rules(), ['iifname "wlan_bridge" tcp dport 8471 accept comment "jap-ridetube-d-remote"', 'iifname "usb0" accept']);
        assert.deepStrictEqual(fs.readdirSync(z.dir).filter((f) => !/^nft/.test(f)), ['ctl.sock.other']);
    }],
    ['carlogs in the daemon: hello\'s caps carry carlogs; collect_logs over ctl.sock refused while ctl.sock is shared, then collected and served; the daemon\'s exit removes the rule and the file', async () => {
        const ytd = require(path.join(SVC, 'ytd.js'));
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-ytd-')), src = path.join(tmp, 'src-gen'), nftState = path.join(tmp, 'nft');
        fs.mkdirSync(src);
        const port = await freePort(), logs = [];
        const d = new ytd.Daemon({ someip: { buildProxy: () => new Promise(() => {}) }, srcGen: src, cacheDir: path.join(tmp, 'cache'), logDir: tmp, ramDir: null,
            sock: path.join(tmp, 'ctl.sock'), stateDir: path.join(tmp, 'state'), accountFile: path.join(tmp, 'account.json'), noSetuid: true, spare: false,
            ytRequest: () => Promise.resolve({ status: 404, body: '' }), logsDir: tmp, logsRoot: unitTree(), logsLocal: true, logsPort: port, logsPollMs: 50,
            nft: [process.execPath, FAKE_NFT, nftState], interfaces: () => ({ wlan_bridge: [{ family: 'IPv4', address: '127.0.0.1', internal: false }] }),
            mgrUid: process.getuid(), log: (m) => logs.push(m) });
        const real = fs.chownSync;
        fs.chownSync = () => {};
        try {
            d.start();
            await until(() => fs.existsSync(d.opts.sock), 3000, 'ctl.sock');
            const c = await new Promise((resolve, reject) => { const s = net.connect(d.opts.sock, () => resolve(s)); s.on('error', reject); });
            const evs = [];
            let buf = '';
            c.on('data', (b) => { buf += b; let i; while ((i = buf.indexOf('\n')) >= 0) { evs.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
            const send = (o) => c.write(JSON.stringify(o) + '\n');
            send({ cmd: 'hello', app: '0.6.72' });
            const h = await until(() => evs.filter((e) => e.ev === 'hello').pop(), 5000, 'hello');
            assert.ok(h.caps.indexOf('carlogs') >= 0, 'hello caps: ' + h.caps);
            d.sockShared = () => true;
            send({ cmd: 'collect_logs', on: true });
            assert.deepStrictEqual(await until(() => evs.filter((e) => e.ev === 'carlogs').pop(), 3000, 'refused'),
                { ev: 'carlogs', state: 'error', error: 'the control socket is open to every app' });
            d.sockShared = () => false;
            send({ cmd: 'collect_logs' });
            await until(() => evs.filter((e) => e.ev === 'carlogs').length === 2, 3000, 'the state only');
            send({ cmd: 'collect_logs', on: true });
            const e = await until(() => evs.filter((v) => v.ev === 'carlogs' && v.state === 'ready' && v.url).pop(), 15000, 'ready');
            const token = /#([0-9a-f]{32})$/.exec(e.url)[1];
            const rules = () => { try { return JSON.parse(fs.readFileSync(nftState + '.json', 'utf8')).rules.length; } catch (x) { return 0; } };
            await until(() => rules() === 1, 3000, 'the rule');
            assert.strictEqual((await req(port, 'GET', '/car-logs.tar.gz', 'b'.repeat(32))).status, 401);
            assert.ok(fs.readdirSync(tmp).filter((f) => /^car-logs-/.test(f)).length === 1, 'the file on the runtime folder');
            await d.close();
            assert.deepStrictEqual([fs.readdirSync(tmp).filter((f) => /^car-logs-/.test(f)), rules()], [[], 0], 'exit: the file and the rule gone');
            assert.ok(await refused(port) && token, 'nothing listens');
            c.destroy();
        } finally { fs.chownSync = real; }
    }]
];
