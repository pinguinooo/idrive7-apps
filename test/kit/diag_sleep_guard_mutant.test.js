'use strict';
/* The sleep guard's checks must catch each way of breaking it: copies of diag.js + condition.js in a temp folder,
 * one mutation each (the mutation must really apply), and run() on each copy must fail; the unmutated copy passes. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { run } = require('./sleep_guard_checks');

const KIT = path.join(__dirname, '..', '..', 'kit', 'runtime');
const DIAG = fs.readFileSync(path.join(KIT, 'diag.js'), 'utf8');
const COND = fs.readFileSync(path.join(KIT, 'condition.js'), 'utf8');

const MUTANTS = [
    ['M1 the guard removed', (s) => s.split('\n').filter((l) => !/\/\/ sleep guard$/.test(l)).join('\n')],
    ['M2 parked() never holds', (s) => s.replace('    parked() {\n', "    parked() {\n        return '';\n")],
    ['M3 the ignition exemption removed', (s) => s.replace('const ignition = this.carState !== undefined && this.carState >= 7;', 'const ignition = false;')],
    ['M4 no grace', (s) => s.replace('const GRACE_MS = 60000;', 'const GRACE_MS = 0;')],
    ['M5 the wall clock', (s) => s.replace('Diag.clock = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };', 'Diag.clock = () => Date.now();')],
];

function copy(diagText) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sleep-guard-'));
    fs.writeFileSync(path.join(dir, 'diag.js'), diagText);
    fs.writeFileSync(path.join(dir, 'condition.js'), COND);
    return dir;
}
const clean = (dir) => {
    ['diag.js', 'condition.js'].forEach((f) => { const p = path.join(dir, f); delete require.cache[p]; fs.unlinkSync(p); });
    fs.rmdirSync(dir);
};

module.exports = [
    ['sleep guard mutants: an unmutated copy passes, each of M1-M5 fails the checks', async () => {
        let dir = copy(DIAG);
        try { await run(path.join(dir, 'diag.js'), path.join(dir, 'condition.js')); } finally { clean(dir); }
        for (const m of MUTANTS) {
            const text = m[1](DIAG);
            assert.notStrictEqual(text, DIAG, m[0] + ': the mutation applies');
            dir = copy(text);
            let failed = false;
            try { await run(path.join(dir, 'diag.js'), path.join(dir, 'condition.js')); } catch (e) { failed = true; } finally { clean(dir); }
            assert(failed, m[0] + ': the checks must fail');
        }
    }],
];
