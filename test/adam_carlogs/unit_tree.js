'use strict';
/* A head unit's files for the collector's tests (not a test file): test/ridetube_plus/carlogs.test.js's unitTree and
 * proc helpers, copied, plus tree020(): what Car Logs 0.2.0 collects (the shutdown records, the waze-on-cluster journals
 * and ring, a third-party app with secrets, coordinates and addresses in its log and settings, tools, the Store's
 * updater with its credentials, sources and local conf, mgu-deploy's state and snapshots, /proc and /sys, and
 * /sys/power/wakeup_count as a FIFO). collect() runs the helper's carlogs.js as the daemon does; untar() reads the
 * archive with this machine's tar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const CL = path.join(__dirname, '..', '..', 'native', 'adam-carlogs-d');
const CARLOGS = path.join(CL, 'carlogs.js');
const REG = 'var/opt/public/oap/oap_12201/data/apps/';

function mkdirp(d) { if (fs.existsSync(d)) return; mkdirp(path.dirname(d)); fs.mkdirSync(d); }   // Node 8: no recursive mkdir
function put(root, rel, text, mode) { const f = path.join(root, rel); mkdirp(path.dirname(f)); fs.writeFileSync(f, text); if (mode) fs.chmodSync(f, mode); }
function link(root, rel, target) { const f = path.join(root, rel); mkdirp(path.dirname(f)); fs.symlinkSync(target, f); }
function walk(dir, out) {
    out = out || {};
    fs.readdirSync(dir).forEach((n) => {
        const f = path.join(dir, n), st = fs.lstatSync(f);
        if (st.isDirectory()) walk(f, out);
        else if (st.isFIFO()) out[f] = 'fifo:' + st.mtime.getTime();
        else out[f] = st.size + ':' + st.mtime.getTime() + ':' + (st.isSymbolicLink() ? fs.readlinkSync(f) : fs.readFileSync(f).toString('base64'));
    });
    return out;
}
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
    link(root, 'var/opt/public/oap/oap_12250/data/link.log', path.join(root, 'var/opt/mgu-updater/credentials/tokens.json'));
    fs.linkSync(path.join(root, 'var/opt/public/oap/oap_12202/data/settings.json'), path.join(root, 'var/opt/public/oap/oap_12250/data/hard.log'));
    put(root, 'var/opt/public/oap/oap_12250/data/x$(touch PWNED).log', 'odd\n');
    return root;
}

const T = (s) => new Date(s).getTime() / 1000;
const SECRETS = ['WIFI-PASS-NEVER', 'STORE-TOKEN-NEVER', 'STORE-SETTINGS-NEVER', 'STORE-CONFIG-NEVER', 'SOURCES-NEVER', 'UPDATER-LOCAL-NEVER',
    'UPDATER-STATE-NEVER', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789', '40.71234', '74.00567', '40.712345', '74.005678', 'Elm Street', '123 Oak Ave',
    '12 Main Street', '62704', 'HomeNet', 'COOKIE-NEVER'];
const AMB_LOG = ['2026-12-02T19:30:00.000Z gps fix lat=40.71234 lon=-74.00567', 'route start 40.712345, -74.005678 ok', 'Turn left onto Elm Street',
    'home at 123 Oak Ave', 'region Springfield IL 62704', 'push token ghp_abcdefghijklmnopqrstuvwxyz0123456789', 'Cookie: COOKIE-NEVER',
    'wifi psk=WIFI-PASS-NEVER', 'ambient mode auto, brightness 70', ''].join('\n');

// 0.2.0's items on top of unitTree()
function tree020(root) {
    root = root || unitTree();
    put(root, 'var/opt/mgu-deploy/last-shutdown', 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c normal 1069 recmgr\n');
    put(root, 'var/opt/mgu-deploy/safe-mode-count', '0\n');
    put(root, 'var/opt/mgu-deploy/safe-mode-crashes', '\n');
    put(root, 'var/opt/mgu-deploy/restart-requested', 'no\n');
    put(root, 'var/opt/mgu-deploy/safe-mode', '{"active":false}');
    put(root, 'var/opt/mgu-render/hmi-shutdown', 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c none\n');
    put(root, 'var/opt/mgu-render/hmi-boot', 'boot=bd5edd0a mounted=1 confirmed=1\n');
    put(root, 'var/opt/mgu-render/status.json', '{"hmi":"ok"}');
    put(root, 'var/opt/waze-on-cluster/shutdown', 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c stopped up 1060\n');
    put(root, 'var/opt/waze-on-cluster/shutdown-aapd', 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c running up 1061\n');
    put(root, 'var/opt/waze-on-cluster/boot-recovery.json', '{"recovered":0}');
    put(root, 'var/opt/public/sin/recmgr/restartInfo.xml', '<restart reason="none"/>\n');
    put(root, 'var/opt/public/sin/crashhandler/restartInfo.xml', '<restart reason="crash"/>\n');
    put(root, 'run/mgu-render/trace.log', 'trace: hmi up\n');
    ['journal-20261207T031000Z-boot.log', 'journal-20261208T190000Z-shutdown.log', 'journal-20261209T130500Z-boot.log']
        .forEach((n) => put(root, 'var/opt/waze-on-cluster/journal/' + n, n + ' line one\nnodestatemanager: shutdown\n'));
    put(root, 'run/waze-on-cluster-journal/journal.log', 'ring now\n');
    put(root, 'run/waze-on-cluster-journal/journal.log.1', 'ring before\n');
    // a third-party app, and what must never leave the car
    put(root, REG + 'ambient_config.json', '{"id":"ambient_config","userId":12233}');
    put(root, 'var/opt/public/oap/oap_12233/data/ambient.log', AMB_LOG);
    put(root, 'var/opt/public/oap/oap_12233/data/ambient.log.1', 'older ambient line\n');
    put(root, 'var/opt/public/oap/oap_12233/data/settings.json', '{"psk":"WIFI-PASS-NEVER","ssid":"HomeNet","lat":40.71234,"lon":-74.00567,"address":"12 Main Street","mode":"auto"}');
    put(root, 'var/opt/public/oap/oap_12233/data/cache.bin', 'not a log');
    put(root, 'var/opt/public/oap/oap_12202/data/store-config.json', '{"k":"STORE-CONFIG-NEVER"}');
    put(root, 'var/opt/public/oap/oap_12299/data/orphan.log', 'no registry names me\n');
    // tools
    put(root, 'var/opt/waze-on-cluster/versions/0.14.30/component.json', '{"version":"0.14.30"}');
    put(root, 'var/opt/waze-on-cluster/versions/0.14.33/component.json', '{"version":"0.14.33"}');
    link(root, 'var/opt/waze-on-cluster/current', 'versions/0.14.33');
    put(root, 'var/opt/waze-on-cluster/log/woc.log', 'woc: started for boot bd5edd0a\n');
    put(root, 'var/opt/waze-on-cluster/waze-on-cluster.local.conf', 'password=X\nlevel=2\n');
    put(root, 'var/opt/mgu-updater/versions/0.8.69/component.json', '{}');
    put(root, 'var/opt/mgu-updater/log/updater.log', 'updater: checked 2 sources\n');
    put(root, 'var/opt/mgu-updater/sources.json', '{"s":"SOURCES-NEVER"}');
    put(root, 'var/opt/mgu-updater/mgu-updater.local.conf', 'k=UPDATER-LOCAL-NEVER\n');
    put(root, 'var/opt/mgu-updater/updater.local.conf', 'k=UPDATER-LOCAL-NEVER\n');
    put(root, 'var/opt/mgu-updater/status.json', '{"k":"UPDATER-LOCAL-NEVER"}');
    put(root, 'var/opt/mgu-updater/state/x.json', '{"k":"UPDATER-STATE-NEVER"}');
    put(root, 'var/opt/mgu-deploy/state.json', JSON.stringify({ tools: { 'waze-on-cluster': { version: '0.14.33' }, 'mgu-updater': { version: '0.8.69' }, '../etc': { version: '1' } },
        apps: { ambient_config: { uid: 12233, version: '2.8.13' }, adam_mtrack: { uid: 12250, version: '0.1.7' } },
        created_dirs: ['/etc/systemd/system/var-opt-ro.service.d', '/etc/systemd/system/../../evil', '/var/opt/x'] }));
    put(root, 'etc/systemd/system/var-opt-ro.service.d/50-waze-on-cluster.conf', '[Service]\n');
    put(root, 'var/opt/mgu-deploy/backups/20261202-192900/manifest.json', JSON.stringify({ command: 'install cluster-render', created: '2026-12-02T19:29:00Z', firmware: 'P18_23w44', entries: [1, 2, 3] }));
    put(root, 'var/opt/mgu-deploy/backups/stock/manifest.json', JSON.stringify({ command: 'stock', created: '2026-11-01T10:00:00Z', firmware: 'P18_23w44', entries: [] }));
    // /proc and /sys
    put(root, 'proc/cmdline', 'ro rootwait bootmode=APP1 hwvariant=HIGHF ABL.boot=c ABL.reset=power-on ABL.status=0x9 quiet\n');
    put(root, 'proc/stat', 'cpu 1 2 3\nbtime 1796649597\nprocesses 900\n');
    put(root, 'proc/mounts', '/dev/root / ext4 ro 0 0\n/dev/mmcblk0p10 /var/opt ext4 rw,noatime,data=ordered 0 0\ntmpfs /run tmpfs rw 0 0\n');
    put(root, 'sys/fs/ext4/mmcblk0p10/errors_count', '3\n');
    put(root, 'sys/fs/ext4/mmcblk0p10/first_error_time', '1796500000\n');
    put(root, 'sys/class/watchdog/watchdog0/bootstatus', '0\n');
    ['name:hda_wake', 'active_count:7', 'event_count:7', 'wakeup_count:2', 'expire_count:0', 'active_time_ms:0', 'total_time_ms:41', 'max_time_ms:12',
        'last_change_ms:91000', 'prevent_suspend_time_ms:0'].forEach((kv) => put(root, 'sys/class/wakeup/wakeup0/' + kv.split(':')[0], kv.split(':')[1] + '\n'));
    put(root, 'sys/kernel/debug/wakeup_sources', 'name\t\tactive_count\nhda_wake\t7\n');
    put(root, 'sys/fs/pstore/dmesg-ramoops-0', 'Panic#1 Part1\n<0>Kernel panic - not syncing\n');
    mkdirp(path.join(root, 'sys/power'));
    spawnSync('mkfifo', [path.join(root, 'sys/power/wakeup_count')]);
    spawnSync('mkfifo', [path.join(root, 'sys/power/autosleep')]);
    put(root, 'sys/power/pm_wakeup_irq', '41\n');
    // the times the installed section prints (set last: making a file changes its folder's mtime)
    fs.utimesSync(path.join(root, 'var/opt/waze-on-cluster/versions/0.14.30'), T('2026-11-20T10:00:00Z'), T('2026-11-20T10:00:00Z'));
    fs.utimesSync(path.join(root, 'var/opt/waze-on-cluster/versions/0.14.33'), T('2026-12-02T19:29:00Z'), T('2026-12-02T19:29:00Z'));
    return root;
}

let n = 0;
function collect(root, extra) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-out-'));
    const out = path.join(dir, 'car-logs-20261209-1400' + String(n++ % 100).padStart(2, '0') + '.tar.gz');
    const cfg = Object.assign({ out, root, local: true, trustUid: process.getuid(), known: {}, salt: 'test' }, extra || {});
    const t0 = Date.now(), r = spawnSync(process.execPath, [CARLOGS, 'collect'], { input: JSON.stringify(cfg), encoding: 'utf8', cwd: dir, timeout: 30000 });
    const res = JSON.parse(r.stdout.trim().split('\n').pop());
    return { res, out, dir, ms: Date.now() - t0 };
}
function untar(file) {
    const to = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-x-'));
    const r = spawnSync('tar', ['-xzf', file, '-C', to], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, 'tar -xzf: ' + r.stderr);
    const got = {};
    Object.keys(walk(to)).forEach((f) => { got[path.relative(to, f)] = fs.readFileSync(f, 'utf8'); });
    return got;
}
// the archive -> {names: [unit paths under files/], file(p), cmds, list}
function archive(c) {
    const got = untar(c.out), key = Object.keys(got)[0].split('/')[0] + '/';
    return { got, names: Object.keys(got).filter((k) => k.indexOf(key + 'files/') === 0).map((k) => k.slice(key.length + 5)),
        file: (p) => got[key + 'files' + p], cmds: got[key + 'commands.txt'], list: got[key + 'files.txt'], all: Object.keys(got).map((k) => k + '\n' + got[k]).join('\n') };
}
// one section of commands.txt
const section = (cmds, title) => ((cmds.split('\n===== ' + title + '\n')[1] || '').split('\n===== ')[0]);

module.exports = { CL, CARLOGS, REG, mkdirp, put, link, walk, proc, unitTree, tree020, collect, untar, archive, section, SECRETS, AMB_LOG };
