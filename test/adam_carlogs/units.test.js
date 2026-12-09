'use strict';
/* The helper's idle footprint, read from what the Store installs (component.json and the two systemd units): one unix
 * socket on /run held by systemd, no process until the Car Logs app connects (Accept=yes: one helper per connection,
 * at most one), none afterwards (no Restart=, no [Install] on the service, no timer or path unit, nothing listening on
 * the network); and nothing that clashes with RideTube Plus installed beside it. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const R = path.join(__dirname, '..', '..');
const CL = path.join(R, 'native', 'adam-carlogs-d'), RT = path.join(R, 'native', 'jap-ridetube-d');
const comp = () => JSON.parse(fs.readFileSync(path.join(CL, 'component.json'), 'utf8'));
// a unit file -> {section: {key: [values]}} (comments and blank lines left out)
function unit(name) {
    const out = {};
    let sec = null;
    fs.readFileSync(path.join(CL, 'systemd', name), 'utf8').split('\n').forEach((l) => {
        l = l.trim();
        if (!l || l[0] === '#' || l[0] === ';') return;
        const m = /^\[(.+)\]$/.exec(l);
        if (m) { sec = out[m[1]] = out[m[1]] || {}; return; }
        const i = l.indexOf('=');
        assert.ok(sec && i > 0, name + ': a line outside a section: ' + l);
        const k = l.slice(0, i).trim();
        (sec[k] = sec[k] || []).push(l.slice(i + 1).trim());
    });
    return out;
}
const one = (u, sec, k) => { assert.ok(u[sec] && u[sec][k] && u[sec][k].length === 1, sec + ' ' + k + ' once'); return u[sec][k][0]; };

module.exports = [
    ['U1: component.json installs the five files and the licence, the socket and the template service, and enables the socket alone', () => {
        const c = comp();
        assert.deepStrictEqual([c.id, c.kind, c.version, c.license, c.uninstallable, c.mguHmi], ['adam-carlogs-d', 'tool', '0.2.0', 'GPL-3.0-or-later', true, ['ID7']]);
        assert.deepStrictEqual(c.requires, { 'mgu-deploy': '0.7.11' }, 'the deploy tool that whitelists every unit in recmgr');
        assert.deepStrictEqual(c.files.map((f) => f.path), ['carlogsd.js', 'carlogs.js', 'evidence.js', 'remote.js', 'ytd.js', 'LICENSE']);
        c.files.forEach((f) => { assert.strictEqual(f.mode, '0644'); assert.ok(fs.statSync(path.join(CL, f.from)).isFile(), f.from); });
        assert.deepStrictEqual(c.units, [{ name: 'adam-carlogs-d.socket', from: 'systemd/adam-carlogs-d.socket' },
            { name: 'adam-carlogs-d@.service', from: 'systemd/adam-carlogs-d@.service' }]);
        c.units.forEach((u) => assert.ok(fs.existsSync(path.join(CL, u.from)), u.from));
        assert.deepStrictEqual(c.enable, [{ unit: 'adam-carlogs-d.socket', target: 'sockets.target' }]);
        assert.deepStrictEqual(c.recmgr, ['adam-carlogs-d', 'adam-carlogs-d@']);
        ['restart', 'internet', 'uids', 'check', 'postInstall', 'keepRunning', 'dropins', 'build', 'activate'].forEach((k) => assert.strictEqual(c[k], undefined, k));
        assert.deepStrictEqual(fs.readdirSync(path.join(CL, 'systemd')).sort(), ['adam-carlogs-d.socket', 'adam-carlogs-d@.service'], 'no timer or path unit');
    }],
    ['U2: the socket: one unix socket on /run (no port, address or datagram), one helper per connection, at most one, 0660 tm_oap_app', () => {
        const u = unit('adam-carlogs-d.socket'), s = u.Socket;
        assert.deepStrictEqual(Object.keys(s).filter((k) => /^Listen/.test(k)), ['ListenStream']);
        assert.strictEqual(one(u, 'Socket', 'ListenStream'), '/run/adam-carlogs-d/ctl.sock');
        assert.deepStrictEqual([one(u, 'Socket', 'Accept'), one(u, 'Socket', 'MaxConnections'), one(u, 'Socket', 'SocketMode'), one(u, 'Socket', 'SocketGroup'),
            one(u, 'Socket', 'RemoveOnStop')], ['yes', '1', '0660', 'tm_oap_app', 'yes']);
        assert.strictEqual(one(u, 'Install', 'WantedBy'), 'sockets.target');
        assert.ok(!s.Service && !s.FileDescriptorName, 'its own template service');
    }],
    ['U3: the service: no [Install], no Restart=, no RuntimeDirectory=; ExecStart with the escaped instance; the socket as stdin and stdout', () => {
        const u = unit('adam-carlogs-d@.service');
        assert.strictEqual(u.Install, undefined, 'no [Install]');
        ['Restart', 'RuntimeDirectory', 'WatchdogSec', 'Type'].forEach((k) => assert.strictEqual(u.Service[k], undefined, k));
        assert.strictEqual(one(u, 'Service', 'ExecStart'), '/usr/bin/node /var/opt/adam-carlogs-d/current/carlogsd.js %i');
        assert.deepStrictEqual([one(u, 'Service', 'User'), one(u, 'Service', 'StandardInput'), one(u, 'Service', 'StandardOutput'), one(u, 'Service', 'StandardError')],
            ['root', 'socket', 'socket', 'journal']);
        assert.ok(Number(one(u, 'Service', 'TimeoutStopSec')) <= 5);
        assert.strictEqual(one(u, 'Service', 'LimitCORE'), '1');
        assert.strictEqual(one(u, 'Unit', 'RequiresMountsFor'), '/var/opt');
        assert.ok(!u.Timer && !u.Path);
    }],
    ['U4: the helper\'s defaults: its file on /run, port 8473, rule tag adam-carlogs-d, the Car Logs app id, no environment read', () => {
        const d = require(path.join(CL, 'carlogsd.js')).DEFAULTS;
        assert.ok(/^\/run\//.test(d.logsDir) && d.logsDir.indexOf('/var/opt') < 0);
        assert.deepStrictEqual([d.logsPort, d.tag, d.appId, d.mgrUid, d.root, d.lineMax], [8473, 'adam-carlogs-d', 'adam_carlogs', 12201, '', 4096]);
        assert.ok(fs.readFileSync(path.join(CL, 'carlogsd.js'), 'utf8').indexOf('process.env') < 0, 'no environment overrides');
    }],
    ['U5: nothing clashes with RideTube Plus: tag, port, socket, folder and ids all differ', () => {
        const d = require(path.join(CL, 'carlogsd.js')).DEFAULTS;
        const carlogs = fs.readFileSync(path.join(RT, 'carlogs.js'), 'utf8'), remote = fs.readFileSync(path.join(RT, 'remote.js'), 'utf8');
        const taken = [8470].concat([/logsPort: (\d+)/.exec(carlogs), /remotePort: (\d+)/.exec(remote)].map((m) => Number(m[1])));
        assert.deepStrictEqual(taken, [8470, 8472, 8471]);
        assert.ok(taken.indexOf(d.logsPort) < 0, 'port ' + d.logsPort);
        const tags = [/const TAG = '([^']+)'/.exec(carlogs)[1], /const TAG = '([^']+)'/.exec(remote)[1]];
        assert.ok(tags.indexOf(d.tag) < 0 && tags.every((t) => t.indexOf(d.tag) < 0 && d.tag.indexOf(t) < 0), 'tag ' + d.tag + ' vs ' + tags);
        const rtSock = /remoteSock: '([^']+)'/.exec(remote)[1], rtDir = /logsDir: '([^']+)'/.exec(carlogs)[1];
        assert.ok(path.dirname(rtSock) !== d.logsDir && rtDir !== d.logsDir, 'folders');
        const unitText = fs.readFileSync(path.join(CL, 'systemd', 'adam-carlogs-d.socket'), 'utf8');
        assert.ok(unitText.indexOf('jap-ridetube-d') < 0, 'the socket names nothing of RideTube');
        const rc = JSON.parse(fs.readFileSync(path.join(RT, 'component.json'), 'utf8'));
        assert.ok(rc.id !== comp().id && rc.recmgr.indexOf('adam-carlogs-d') < 0);
    }]
];
