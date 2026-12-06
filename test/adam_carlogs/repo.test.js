'use strict';
/* mgu-repo.json: Car Logs is its own components entry (the apps pattern cannot add one tool to one app), requiring its
 * helper at the helper's own version beside what every app needs, built as the pattern builds every app; the helper is
 * a repo-tree tool (no build step, outside apps/); RideTube Plus's entries stay as they were. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const R = path.join(__dirname, '..', '..');
const repo = () => JSON.parse(fs.readFileSync(path.join(R, 'mgu-repo.json'), 'utf8'));
const byId = (id) => repo().components.filter((c) => c.id === id);

module.exports = [
    ['the app entry: its own folder, the helper at its version, renderd and inputgate as every app, the pattern\'s build; out of the pattern', () => {
        const r = repo(), a = byId('adam_carlogs'), helper = JSON.parse(fs.readFileSync(path.join(R, 'native', 'adam-carlogs-d', 'component.json'), 'utf8'));
        assert.strictEqual(a.length, 1);
        assert.deepStrictEqual([a[0].kind, a[0].path, a[0].manifest, a[0].icon, a[0].mguHmi], ['app', 'apps/adam_carlogs', 'app.json', 'icon.png', ['ID7']]);
        assert.deepStrictEqual(a[0].requires, Object.assign({ 'adam-carlogs-d': helper.version }, r.apps.requires));
        assert.deepStrictEqual(a[0].build, r.apps.build);
        assert.ok(r.apps.exclude.indexOf('adam_carlogs') >= 0, 'in apps.exclude (else the pattern lists it a second time, without its helper)');
        assert.ok(Object.keys(a[0].requires).every((k) => k.indexOf('ridetube') < 0), 'no RideTube requirement');
    }],
    ['the helper entry: a repo-tree tool outside apps/, no build; LICENSE and NOTICE in both folders, the licence installed', () => {
        const t = byId('adam-carlogs-d');
        assert.deepStrictEqual(t, [{ id: 'adam-carlogs-d', kind: 'tool', path: 'native/adam-carlogs-d' }]);
        ['apps/adam_carlogs/LICENSE', 'apps/adam_carlogs/NOTICE', 'native/adam-carlogs-d/LICENSE', 'native/adam-carlogs-d/README.md']
            .forEach((f) => assert.ok(fs.statSync(path.join(R, f)).size > 100, f));
        const c = JSON.parse(fs.readFileSync(path.join(R, 'native', 'adam-carlogs-d', 'component.json'), 'utf8'));
        assert.ok(c.files.some((f) => f.path === 'LICENSE'));
        const app = JSON.parse(fs.readFileSync(path.join(R, 'apps', 'adam_carlogs', 'app.json'), 'utf8'));
        assert.strictEqual(app.version, '0.1.0');
        assert.ok(new RegExp('## ' + app.version.replace(/\./g, '\\.')).test(fs.readFileSync(path.join(R, 'apps', 'adam_carlogs', 'CHANGELOG.md'), 'utf8')));
    }],
    ['RideTube Plus\'s entries are as they were', () => {
        assert.deepStrictEqual(byId('jap-ridetube-d'), [{ id: 'jap-ridetube-d', kind: 'tool', path: 'native/jap-ridetube-d' }]);
        assert.deepStrictEqual(byId('jap-node22'), [{ id: 'jap-node22', kind: 'tool', path: 'native/jap-node22' }]);
        assert.ok(Object.keys(byId('jap_ridetube')[0].requires).indexOf('adam-carlogs-d') < 0, 'RideTube does not need Car Logs either');
    }]
];
