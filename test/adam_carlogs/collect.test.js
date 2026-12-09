'use strict';
/* The helper's collector (native/adam-carlogs-d/carlogs.js, Car Logs 0.2.0), Node 8 as on the car, against a copy of a
 * head unit's files: RideTube Plus's five collector tests (test/ridetube_plus/carlogs.test.js), ported to the helper's
 * own copy now that its collector differs from RideTube's (car-logs.sh's files and sleep sections; a planted symlink, a
 * hard link, an odd name and the Store's tokens and settings never in the archive; the tree unchanged; the redaction;
 * the caps and a hung command; only read-only commands, 0.2.0's two added). 0.2.0's own items: collect_020.test.js. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const U = require('./unit_tree.js');

const CARLOGS = U.CARLOGS, EVIDENCE = path.join(U.CL, 'evidence.js');
const carlogs = require(CARLOGS);
const { redactLog } = require(path.join(U.CL, 'ytd.js'));
const REG = U.REG, walk = U.walk, unitTree = U.unitTree, collect = U.collect, untar = U.untar;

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
        fs.writeFileSync(path.join(root, 'var/opt/cluster-render/log/cluster-render.log'), 'x '.repeat(2500) + '\nNEWEST LINE\n');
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
            /^ps -ef$/, /^ps $/, /^df -h \S+\/var\/opt$/, /^dmesg $/, /^pidof cluster-render cluster-render-idrive7 mgu-renderd mgu-render$/, /^ls -la( \S+)+$/,
            /^systemctl show var-opt-ro\.service( [\w.-]+\.service){6}( -p \w+){6}$/];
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
        const src = fs.readFileSync(CARLOGS, 'utf8'), ev = fs.readFileSync(EVIDENCE, 'utf8');
        const coll = src.slice(src.indexOf('/* ---- the collector'), src.indexOf('/* ---- the server')) + ev;
        const names = [];
        coll.replace(/(?:\bsh\(|run\(env, )'([^']+)'/g, (m, n) => { names.push(n); return m; });
        assert.deepStrictEqual(Array.from(new Set(names)).sort(), ['df', 'dmesg', 'journalctl', 'ls', 'pidof', 'ps', 'systemctl', 'uptime'], 'the commands: ' + names);
        ['restart', 'stop', 'start', 'kill', 'reload', 'enable', 'disable', 'mask', 'isolate', '--vacuum-size', '--rotate', '--flush', '-c']
            .forEach((a) => assert.ok(coll.indexOf("'" + a + "'") < 0, 'an argument that changes something: ' + a));
        assert.ok(!/\bcp\.(exec|execSync|execFile|execFileSync|spawnSync)\(|shell:\s*true|'(sh|bash|rm|mount|reboot|nft|tee|cp|mv)'/.test(coll) && /cp\.spawn\(cmd, args/.test(coll), 'cp.spawn of the command itself: no shell, no change');
        assert.ok(!/writeFile|appendFile|unlinkSync|renameSync|chmod|chown|mkdir/.test(coll.replace(/function writeTarGz[\s\S]*?\n}\n/, '').replace(/async function collect[\s\S]*?\n}\n/, '')),
            'the collector writes only its own archive (writeTarGz, collect)');
        // evidence.js: no write of any kind, no child process of its own, no clearing argument (dmesg -c / -C, --clear)
        assert.ok(!/writeFile|appendFile|unlink|rename|chmod|chown|mkdir|symlink|truncate|utimes|\bcp\.|require\('child_process'\)/.test(ev), 'evidence.js writes or spawns');
        ["'-c'", "'-C'", "'--clear'", "'cat'"].forEach((a) => assert.ok(ev.indexOf(a) < 0, 'evidence.js: ' + a));
    }]
];
