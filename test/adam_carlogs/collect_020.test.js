'use strict';
/* Car Logs 0.2.0's collection, one test per new item, on a copy of a head unit's files (unit_tree.js tree020): the
 * shutdown records, the waze-on-cluster journals, every app's logs and settings, every tool's, the installed section,
 * the reset reason and mounts, the wakeup sources (never /sys/power/wakeup_count), the full var-opt-ro unit; missing,
 * unreadable and linked files never fail the capture; the caps and their order; the redaction leaves today's lines as
 * they were and costs at most as much again as today's; the tree unchanged. Node 8 as on the car. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const U = require('./unit_tree.js');

const carlogs = require(U.CARLOGS);
const evidence = require(path.join(U.CL, 'evidence.js'));
const { redactLog } = require(path.join(U.CL, 'ytd.js'));
const D = 'var/opt/public/oap/oap_12233/data/';
const INSTALLED = 'installed: tools, apps and when each changed (UTC; mtime and ctime of the folders, never their contents)';
const red = (t) => evidence.scrub(carlogs.redact(t, (s) => redactLog(s, {}, 'salt', null)));
const noSecrets = (a) => U.SECRETS.forEach((s) => assert.ok(a.all.indexOf(s) < 0, s + ' in the archive'));

// fake unit commands first on PATH; each writes down how it was called
function fakes(extra) {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-bin-')), calls = path.join(bin, 'calls.log');
    const fake = (name, body) => fs.writeFileSync(path.join(bin, name), '#!/bin/sh\necho "' + name + ' $*" >> "' + calls + '"\n' + body + '\n', { mode: 0o755 });
    fake('ls', 'exec /bin/ls "$@"');
    fake('uptime', 'echo " 13:22:36 up 17 min,  load average: 17.28, 12.11, 6.77"');
    fake('systemctl', 'case "$1" in show) echo "Id=$2"; echo ActiveState=inactive;; --failed) echo "0 loaded units listed";; ' +
        'list-unit-files) printf "var-opt-ro.service static\\nnsm-shutdown.service enabled\\n";; ' +
        'cat) i=0; while [ $i -lt 60 ]; do echo "# $2 line $i"; i=$((i+1)); done;; *) echo "status line";; esac');
    fake('journalctl', 'echo "x mainapp: started"');
    fake('ps', 'echo "  10 /usr/bin/node javascript/app.js"');
    fake('df', 'echo "/dev/mmcblk0p10 35G 4G 29G 13% /var/opt"');
    fake('dmesg', 'echo "[    2.100000] EXT4-fs (mmcblk0p10): recovery complete"; echo "[    2.2] usb 1-1: new device"; echo "[    0.5] PM: suspend entry"');
    fake('pidof', 'echo 2836 2814');
    Object.keys(extra || {}).forEach((k) => fake(k, extra[k]));
    return { bin, calls, ran: () => fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean) };
}
const REAL_LINES = ['2026-12-06 20:23:09.047 I ramses: 1796588588.937 [ Info  ] ramses.Framework      | Ramses log levels: Contexts INFO, Console INFO, DLT INFO',
    '2026-12-07 02:53:30.512 W INCIDENT target hud back after 2118 ms, full request', '2026-12-03T02:24:03.314Z INFO loop MAIN: 5.0 ms per frame in JS (GPU renderer)',
    '2026-12-04T13:57:39.988Z SDK_WARN ProvisioningNotifier::provisioningHandler Provisioning data missing for adam_vitals.',
    '2026-12-04T18:08:46.529Z INFO renderd: on screen', '2026-12-06T22:12:14.500Z INFO raw engine temperatures: [150,157]',
    '2026-12-07T02:47:07.707Z INFO raw tyre temperature: [95,92,94,94]', '2026-12-07T03:09:57.743Z INFO transport busy (APP_REQUEST_TEMPORARILY_NOT_ACCEPTED), retrying',
    '2026-12-09 13:04:50.845 I start: cluster-render 0.9.1, pid 1369', '2026-11-07T08:10:00.000Z INFO rpm samples/s: 0.0, notified/s 0.0',
    '2026-11-07T09:30:12.200Z INFO exit code 0 rss=61MB', '2026-12-09 13:04:51.000 I dcsm: Dcsm2 not available'];

module.exports = [
    ['C1: the shutdown records, each under files/<unit path> with its boot-id line whole, listed first', () => {
        const a = U.archive(U.collect(U.tree020()));
        evidence.RECORDS.forEach((p) => assert.ok(a.file(p) !== undefined, p + ' not collected'));
        assert.strictEqual(a.file('/var/opt/mgu-deploy/last-shutdown'), 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c normal 1069 recmgr\n');
        assert.strictEqual(a.file('/var/opt/waze-on-cluster/shutdown'), 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c stopped up 1060\n');
        assert.strictEqual(a.file('/var/opt/mgu-render/hmi-shutdown'), 'bd5edd0a-d215-4f36-8afd-815b0ef48b4c none\n');
        assert.deepStrictEqual(a.list.split('\n').slice(0, evidence.RECORDS.length), evidence.RECORDS, 'the records first in files.txt');
        const l = a.list.split('\n').filter(Boolean);
        assert.strictEqual(new Set(l).size, l.length, 'each file once (cluster-render\'s log is both car-logs.sh\'s and a tool\'s)');
    }],
    ['C2: the waze-on-cluster journals, every kept one newest first, then the /run ring\'s two files', () => {
        const a = U.archive(U.collect(U.tree020())), l = a.list.split('\n');
        const j = l.filter((p) => /waze-on-cluster\/journal\/|waze-on-cluster-journal\//.test(p));
        assert.deepStrictEqual(j, ['/var/opt/waze-on-cluster/journal/journal-20261209T130500Z-boot.log', '/var/opt/waze-on-cluster/journal/journal-20261208T190000Z-shutdown.log',
            '/var/opt/waze-on-cluster/journal/journal-20261207T031000Z-boot.log', '/run/waze-on-cluster-journal/journal.log', '/run/waze-on-cluster-journal/journal.log.1']);
        assert.ok(/nodestatemanager: shutdown/.test(a.file(j[1])) && a.file(j[4]) === 'ring before\n', 'their contents');
    }],
    ['C3: every app: a third-party app\'s logs and settings, redacted; never the Store\'s settings; no settings at all when the Store is unknown', () => {
        const root = U.tree020();
        U.put(root, U.REG + 'evil_app.json', '{"id":"evil_app","userId":12202}');   // a registry entry naming the Store's folder
        const a = U.archive(U.collect(root));
        ['ambient.log', 'ambient.log.1', 'settings.json'].forEach((n) => assert.ok(a.file('/' + D + n) !== undefined, n + ': ' + a.names.join(' ')));
        assert.ok(a.file('/' + D + 'cache.bin') === undefined && a.file('/var/opt/public/oap/oap_12201/data/apps/ambient_config.json') !== undefined, 'logs and settings only; the registry entry');
        assert.strictEqual(a.file('/' + D + 'settings.json'), '{"psk":"[secret]","ssid":"[secret]","lat":"[location]","lon":"[location]","address":"[address]","mode":"auto"}');
        assert.ok(/ambient mode auto, brightness 70/.test(a.file('/' + D + 'ambient.log')), 'the rest of the log kept');
        assert.ok(a.names.every((p) => p.indexOf('oap_12202/data/settings.json') < 0 && p.indexOf('store-config') < 0) && /oap_12202: evil_app named the Store's folder/.test(a.cmds), 'the Store\'s settings never');
        assert.ok(a.names.every((p) => p.indexOf('oap_12299') < 0) && /oap_12299: no app in state\.json names it/.test(a.cmds), 'a folder no registry names: only named');
        noSecrets(a);
        // the Store's registry entry world-writable: its folder unknown, so no settings from any other app; their logs still
        fs.chmodSync(path.join(root, U.REG + 'robertn_store.json'), 0o666);
        const b = U.archive(U.collect(root));
        assert.ok(b.file('/' + D + 'settings.json') === undefined && b.file('/' + D + 'ambient.log') !== undefined, b.names.join(' '));
        assert.ok(/every other app's settings: the Store's registry entry is missing or not MainApp's/.test(b.cmds), b.cmds.slice(0, 900));
    }],
    ['C4: every tool: its logs and local conf (redacted); from mgu-updater its log alone, never credentials, sources, local conf or state', () => {
        const a = U.archive(U.collect(U.tree020()));
        assert.strictEqual(a.file('/var/opt/waze-on-cluster/log/woc.log'), 'woc: started for boot bd5edd0a\n');
        assert.strictEqual(a.file('/var/opt/waze-on-cluster/waze-on-cluster.local.conf'), 'password=[secret]\nlevel=2\n');
        assert.deepStrictEqual(a.names.filter((p) => p.indexOf('/var/opt/mgu-updater/') === 0), ['/var/opt/mgu-updater/log/updater.log']);
        assert.ok(a.names.every((p) => !/credentials|sources\.json|updater\.local\.conf|mgu-updater\/state\//.test(p)), a.names.join(' '));
        noSecrets(a);
    }],
    ['C5: installed: every tool\'s versions with exact times and current, the apps with uid and version, the drop-ins, the snapshots; odd ids ignored', () => {
        const s = U.section(U.archive(U.collect(U.tree020())).cmds, INSTALLED);
        assert.ok(/\nwaze-on-cluster state\.json 0\.14\.33 folder mtime /.test(s) && /\n  current -> versions\/0\.14\.33\n/.test(s), s);
        assert.ok(/\n  versions\/0\.14\.30 mtime 2026-11-20T10:00:00\.000Z ctime /.test(s) && /\n  versions\/0\.14\.33 mtime 2026-12-02T19:29:00\.000Z ctime /.test(s), s);
        assert.ok(/\nambient_config uid 12233 version 2\.8\.13 registry mtime /.test(s) && /\n  ambient\.log file size \d+ mtime /.test(s), s);
        assert.ok(/\n\/etc\/systemd\/system\/var-opt-ro\.service\.d mtime [^\n]+\n  50-waze-on-cluster\.conf file mtime /.test(s), s);
        assert.ok(s.indexOf('\n20261202-192900 created 2026-12-02T19:29:00Z command install cluster-render firmware P18_23w44 entries 3\n') >= 0 &&
            s.indexOf('\nstock created 2026-11-01T10:00:00Z command stock') >= 0, s);
        assert.ok(s.indexOf('../etc') < 0 && s.indexOf('evil') < 0 && s.indexOf('/var/opt/x') < 0, 'a tool id or drop-in path of an odd shape');
        assert.ok(/-- \/var\/opt\/mgu-updater\/state\n  x\.json file size \d+ mtime /.test(s) && s.indexOf('UPDATER-STATE-NEVER') < 0, 'names, never contents');
    }],
    ['C6: the reset reason (kernel command line), boot time, this boot, /var/opt\'s ext4 error counters, watchdogs, pstore; /proc/mounts whole', () => {
        const a = U.archive(U.collect(U.tree020())), s = U.section(a.cmds, 'head-unit start: reset reason, boot time, filesystem');
        ['ABL.reset=power-on', 'ABL.status=0x9', 'ABL.boot=c', 'bootmode=APP1', 'hwvariant=HIGHF', 'btime 1796649597 2026-12-07T13:19:57.000Z',
            'boot_id 3f1c2b9e-7d4a-4c61-9a0e-5b8f2d6c1e07', 'uptime_s 93.51', '/sys/fs/ext4/mmcblk0p10/errors_count: 3', '/sys/fs/ext4/mmcblk0p10/last_error_time: (missing)',
            '/sys/class/watchdog/watchdog0/bootstatus: 0'].forEach((l) => assert.ok(s.split('\n').indexOf(l) >= 0, l + ' in\n' + s));
        assert.ok(/\npstore: dmesg-ramoops-0 \d+ /.test(s) && /Kernel panic/.test(a.file('/sys/fs/pstore/dmesg-ramoops-0')), 'pstore listed and collected');
        assert.strictEqual(U.section(a.cmds, 'filesystem mounts (/proc/mounts)'), '/dev/root / ext4 ro 0 0\n/dev/mmcblk0p10 /var/opt ext4 rw,noatime,data=ordered 0 0\ntmpfs /run tmpfs rw 0 0\n');
    }],
    ['C7: wakeup sources: the counters, the debug file, the other power files (a FIFO named, not read), and wakeup_count never read', () => {
        const t0 = Date.now(), c = U.collect(U.tree020()), s = U.section(U.archive(c).cmds, 'wakeup sources');
        assert.ok(c.res.ok && Date.now() - t0 < 10000, 'no read blocked: ' + (Date.now() - t0) + ' ms');
        assert.ok(s.indexOf('wakeup0 hda_wake active_count=7 event_count=7 wakeup_count=2 expire_count=0 active_time_ms=0 total_time_ms=41 max_time_ms=12 last_change_ms=91000 prevent_suspend_time_ms=0\n') === 0, s);
        assert.ok(/-- \/sys\/kernel\/debug\/wakeup_sources\nname\t\tactive_count\nhda_wake\t7\n/.test(s) && /\n\/sys\/power\/pm_wakeup_irq: 41\n/.test(s), s);
        assert.ok(/\n\/sys\/power\/autosleep: \(not a regular file\)\n/.test(s), 'a FIFO is never opened: ' + s);
        assert.ok(/\n\/sys\/power\/wakeup_count: not read \(a read blocks while wakeup events are in progress\)\n$/.test(s), s);
        assert.strictEqual(evidence.readSys(path.join(U.tree020(), 'sys/power/wakeup_count')), '(not a regular file)');
    }],
    ['C8: on the unit: var-opt-ro.service whole (60 of 60 lines), another unit still 40; the shutdown units\' systemctl show; pidof names cluster-render-idrive7; the ext4 kernel lines', () => {
        const f = fakes(), c = U.collect(U.tree020(), { local: false, path: f.bin + ':/usr/bin:/bin', probeMs: 5000, budgetMs: 15000 });
        const cmds = U.archive(c).cmds, units = U.section(cmds, 'head-unit sleep: lifecycle unit files (systemctl cat)');
        assert.strictEqual((units.match(/^# var-opt-ro\.service line/gm) || []).length, 60, units);
        assert.strictEqual((units.match(/^# nsm-shutdown\.service line/gm) || []).length, 40, 'another unit cut at 40');
        assert.ok(/^Id=var-opt-ro\.service\nActiveState=inactive\n$/.test(U.section(cmds, 'systemd: the shutdown units in this boot')), cmds);
        assert.strictEqual(U.section(cmds, 'head-unit start: kernel filesystem and reset lines'), '[    2.100000] EXT4-fs (mmcblk0p10): recovery complete\n');
        const ran = f.ran();
        assert.ok(ran.indexOf('systemctl show var-opt-ro.service var-opt-rw.service var-opt-ro-force.service var-opt-ro-force-final.service mgu-poweroff.service ' +
            'nodestatemanager-daemon.service recovery-var-opt.service -p Id -p ActiveState -p Result -p ExecMainStartTimestamp -p InactiveEnterTimestamp -p NRestarts') >= 0, ran.join('\n'));
        assert.ok(ran.indexOf('pidof cluster-render cluster-render-idrive7 mgu-renderd mgu-render') >= 0 && ran.filter((l) => l === 'dmesg ').length === 2, ran.join('\n'));
    }],
    ['C9: an empty tree (nothing of 0.2.0 there): still one archive, ok, the new sections say so', () => {
        const c = U.collect(fs.mkdtempSync(path.join(os.tmpdir(), 'carlogs-empty-'))), a = U.archive(c);
        assert.ok(c.res.ok && c.res.files === 0, JSON.stringify(c.res));
        assert.ok(/none of ABL\.reset\/bootmode on the command line/.test(a.cmds) && /\nbtime \(none\)\n/.test(a.cmds) && /errors_count: \(missing\)/.test(a.cmds), a.cmds);
        assert.ok(/\/sys\/class\/wakeup: none\n-- \/sys\/kernel\/debug\/wakeup_sources: \(missing\)\n/.test(a.cmds) && /===== filesystem mounts \(\/proc\/mounts\)\n\(missing\)/.test(a.cmds), a.cmds);
        assert.ok(new RegExp('===== ' + INSTALLED.replace(/[()]/g, '\\$&') + '\n-- tools').test(a.cmds), 'installed still printed');
        assert.ok(a.cmds.indexOf('===== head-unit start: kernel filesystem') < 0 && a.cmds.indexOf('===== systemd: the shutdown units') < 0, 'local: the unit\'s commands left out');
    }],
    ['C10: unreadable items (mode 000) are named with EACCES and the capture is ok', () => {
        if (process.getuid && process.getuid() === 0) return;   // (root reads everything)
        const root = U.tree020();
        ['var/opt/mgu-deploy/last-shutdown', 'var/opt/waze-on-cluster/journal/journal-20261208T190000Z-shutdown.log', 'sys/class/wakeup/wakeup0/name',
            'sys/fs/ext4/mmcblk0p10/errors_count'].forEach((f) => fs.chmodSync(path.join(root, f), 0));
        const c = U.collect(root), a = U.archive(c);
        assert.ok(c.res.ok, JSON.stringify(c.res));
        assert.ok(/\n  \/var\/opt\/mgu-deploy\/last-shutdown: EACCES\n/.test(a.cmds) && /journal-20261208T190000Z-shutdown\.log: EACCES/.test(a.cmds), a.cmds.slice(0, 1200));
        assert.ok(/\nwakeup0 \(EACCES\) active_count=7/.test(a.cmds) && /errors_count: \(EACCES\)/.test(a.cmds), a.cmds);
        assert.ok(a.file('/var/opt/mgu-deploy/hmi-shutdown') === undefined && a.file('/var/opt/mgu-render/hmi-shutdown') !== undefined, 'the rest still collected');
    }],
    ['C11: a symlinked journal, a hard-linked record and a journal folder turned into a link are refused and named; their contents never in', () => {
        const root = U.tree020(), tokens = path.join(root, 'var/opt/mgu-updater/credentials/tokens.json');
        U.link(root, 'var/opt/waze-on-cluster/journal/journal-20261209T999999Z-link.log', tokens);
        fs.unlinkSync(path.join(root, 'var/opt/mgu-deploy/safe-mode'));
        fs.linkSync(tokens, path.join(root, 'var/opt/mgu-deploy/safe-mode'));
        const a = U.archive(U.collect(root));
        assert.ok(/journal-20261209T999999Z-link\.log: a symlink/.test(a.cmds) && /\/var\/opt\/mgu-deploy\/safe-mode: a hard link/.test(a.cmds), a.cmds.slice(0, 1500));
        noSecrets(a);
        // /tmp is everyone's: the updater's log only as root's own file with one name (the tests run as another uid)
        if (process.getuid && process.getuid() !== 0) {
            U.put(root, 'tmp/mgu-updater.log', 'UPDATER-TMP-NOT-ROOTS\n');
            const t = U.archive(U.collect(root));
            assert.ok(t.all.indexOf('UPDATER-TMP-NOT-ROOTS') < 0 && /\/tmp\/mgu-updater\.log: not root's own file with one name/.test(t.cmds), t.cmds.slice(0, 1500));
        }
        const r2 = U.tree020(), j = path.join(r2, 'var/opt/waze-on-cluster/journal');
        fs.renameSync(j, j + '.real');
        fs.symlinkSync(j + '.real', j);
        const b = U.archive(U.collect(r2));
        assert.ok(b.names.every((p) => p.indexOf('/journal/') < 0) && /journal-20261209T130500Z-boot\.log: its folder is a link/.test(b.cmds), b.cmds.slice(0, 1500));
    }],
    ['C12: caps: another app\'s log keeps its newest otherMax bytes; a full archive still holds the records, and what did not fit is named', () => {
        const root = U.tree020();
        fs.writeFileSync(path.join(root, D + 'ambient.log'), 'y '.repeat(1500) + '\nNEWEST AMBIENT\n');
        let a = U.archive(U.collect(root, { otherMax: 500 }));
        assert.ok(a.file('/' + D + 'ambient.log').length === 500 && /NEWEST AMBIENT\n$/.test(a.file('/' + D + 'ambient.log')), 'the newest 500 bytes');
        assert.ok(a.list.indexOf('/' + D + 'ambient.log (its newest 500 of 3016 bytes)') >= 0, a.list);
        assert.strictEqual(carlogs.FILE_MAX, 4 << 20);
        assert.ok(a.file('/var/opt/public/oap/oap_12251/data/adam_shiftlights.log').length > 0, 'our own apps keep FILE_MAX');
        a = U.archive(U.collect(root, { totalMax: 1200 }));
        assert.ok(evidence.RECORDS.every((p) => a.file(p) !== undefined), 'the records first: ' + a.names.join(' '));
        assert.ok(a.file('/' + D + 'ambient.log') === undefined && /ambient\.log: the archive is full \(1200 bytes of files\)/.test(a.cmds), a.cmds.slice(0, 2500));
        assert.deepStrictEqual([evidence.OTHER_MAX, evidence.SET_MAX, carlogs.TOTAL_MAX], [512 << 10, 64 << 10, 24 << 20]);
        // a settings file larger than settingsMax: named, never cut
        a = U.archive(U.collect(root, { settingsMax: 50 }));
        assert.ok(a.file('/' + D + 'settings.json') === undefined && /settings\.json: larger than 50 bytes/.test(a.cmds), a.cmds.slice(0, 2500));
    }],
    ['C13: what must not change: today\'s lines come out of the redaction as they went in', () => {
        ['boot_id bd5edd0a-d215-4f36-8afd-815b0ef48b4c', 'uptime_s 1069.10', ' 13:22:36 up 17 min,  load average: 17.28, 12.11, 6.77',
            '[    0.563130] Command line: ro rootwait clocksource=tsc bootmode=APP1 hwvariant=HIGHF ABL.boot=c ABL.reset=power-on ABL.status=0x9',
            '2026-12-09T13:22:36.767Z', 'exit code 0 rss=61MB', 'cluster-render 0.9.1, pid 1369', 'from 172.16.222.97', 'version 0.3.10',
            'rpm samples/s: 0.0, notified/s 0.0', 'Dcsm2 not available'].concat(REAL_LINES).forEach((l) => assert.strictEqual(red(l), l));
    }],
    ['C14: speed: scrub after redact on 8 MiB of real log lines costs at most as much again as redact alone', () => {
        let t = REAL_LINES.join('\n') + '\n';
        while (t.length < 8 << 20) t += t;
        t = t.slice(0, 8 << 20);
        const r = (s) => carlogs.redact(s, (x) => redactLog(x, {}, 'salt', null));
        r(t.slice(0, 1 << 16)); evidence.scrub(t.slice(0, 1 << 16));
        const best = (fn) => { let m = Infinity; for (let i = 0; i < 2; i++) { const a = Date.now(); fn(); m = Math.min(m, Date.now() - a); } return m; };
        const x = r(t), ta = best(() => r(t)), tb = best(() => evidence.scrub(x));
        console.log('  C14: redact ' + ta + ' ms, scrub ' + tb + ' ms on 8 MiB');
        assert.ok(ta + tb <= 2 * ta, 'redact ' + ta + ' ms, scrub ' + tb + ' ms');
    }],
    ['C14b: a long blob (a base64 settings value, a key in a log) is shortened before the redaction, which is quadratic on it: the capture stays quick', () => {
        const root = U.tree020(), blob = 'QUJD'.repeat(12000), key = 'S0VZ'.repeat(40000);   // 48 KB and 160 KB of one word run
        U.put(root, D + 'settings.json', JSON.stringify({ mode: 'auto', icon: blob }));
        U.put(root, D + 'ambient.log', 'cached ' + key + ' done\n');
        const c = U.collect(root), a = U.archive(c);
        assert.ok(c.res.ok && c.ms < 8000, 'collected in ' + c.ms + ' ms');
        assert.strictEqual(a.file('/' + D + 'settings.json'), '{"mode":"auto","icon":"[48000 characters]"}');
        assert.strictEqual(a.file('/' + D + 'ambient.log'), 'cached [160000 characters] done\n');
        assert.strictEqual(evidence.cutRuns('x'.repeat(255) + ' ' + 'y'.repeat(256)), 'x'.repeat(255) + ' [256 characters]');
    }],
    ['C14c: a keyed value is masked whole: coordinate lists, free-text names, quoted values', () => {
        [['location: 40.71234, -74.00567', 'location: [location]'], ['gps=40.71234,-74.00567', 'gps=[location]'],
            ['coordinates: [40.71234, -74.00567]', 'coordinates: [location]'], ['position: 40.71234 -74.00567', 'position: [location]'],
            ['location: 40.71, -74.00', 'location: [location]'], ['lat=40.71234 lon=-74.00567 speed=3', 'lat=[location] lon=[location] speed=3'],
            ['{"lat": 40.71234, "lon": -74.00567, "event": "shutdown"}', '{"lat": [location], "lon": [location], "event": "shutdown"}'],
            ['ssid: Adams iPhone', 'ssid: [secret]'], ['ssid="Adams iPhone"', 'ssid="[secret]"'],
            ['destination=Joes Diner, 12 Main St', 'destination=[address]'], ['place_name: Joes Diner', 'place_name: [address]']
        ].forEach((x) => assert.strictEqual(red(x[0]), x[1], x[0]));
    }],
    ['C15: the unit tree is unchanged by a collection and no .part is left', () => {
        const root = U.tree020(), before = U.walk(root), c = U.collect(root);
        assert.ok(c.res.ok);
        assert.deepStrictEqual(U.walk(root), before, 'the unit tree changed');
        assert.deepStrictEqual(fs.readdirSync(c.dir), [path.basename(c.out)]);
    }]
];
