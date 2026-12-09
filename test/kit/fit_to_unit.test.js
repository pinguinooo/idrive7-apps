'use strict';
/* kit/tools/build.py fit_to_unit: what a unit's interface catalog lacks is built out (upstream 91c682b, f9b9ca9).
 * The cases live in fit_to_unit_driver.py (python3, as the Store builds on the head unit). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const BUILD = path.join(__dirname, '..', '..', 'kit', 'tools', 'build.py');
const py = (args) => {
    const r = spawnSync('python3', ['-I', '-B'].concat(args), { encoding: 'utf8', timeout: 15000 });
    if (r.error) throw new Error('python3 is needed for this test: ' + r.error.message);
    return r;
};

module.exports = [
    ['build.py compiles', () => {
        const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fit-')), 'build.pyc');
        const r = py(['-c', 'import py_compile, sys; py_compile.compile(sys.argv[1], cfile=sys.argv[2], doraise=True)', BUILD, out]);
        assert.strictEqual(r.status, 0, r.stderr);
    }],
    ['fit_to_unit: no or unreadable catalog, full catalog, missing field / interface / access / instance', () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fit-'));
        const r = py([path.join(__dirname, 'fit_to_unit_driver.py'), tmp]);
        assert.strictEqual(r.status, 0, r.stdout + r.stderr);
        const oks = r.stdout.split('\n').filter((l) => /^ok /.test(l));
        assert.strictEqual(oks.length, 9, r.stdout);
    }],
];
