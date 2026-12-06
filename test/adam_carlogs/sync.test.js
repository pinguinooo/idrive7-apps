'use strict';
/* Car Logs shares RideTube Plus's code by copy (the Store packs a tool only from files in its own folder): each copy is
 * byte-identical to its source, so a change on one side fails here until the other is refreshed. The helper's copies
 * come from native/jap-ridetube-d (RideTube's service), the QR code from RideTube Plus's kit. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const R = path.join(__dirname, '..', '..');
const RT = path.join(R, 'native', 'jap-ridetube-d'), CL = path.join(R, 'native', 'adam-carlogs-d');
const read = (f) => fs.readFileSync(f, 'utf8');
const BUMP = ', then bump native/adam-carlogs-d/component.json (and its version in mgu-repo.json requires and the app\'s CHANGELOG)';
// the text of `function name(` up to its closing line
function fn(src, name) {
    const i = src.indexOf('function ' + name + '(');
    assert.ok(i >= 0, 'no function ' + name);
    return src.slice(i, src.indexOf('\n}\n', i) + 3);
}
// the one line starting `const name =` (or holding `name = ` in a const list)
function constLine(src, name) {
    const l = src.split('\n').filter((x) => x.indexOf('const ' + name + ' =') === 0);
    assert.strictEqual(l.length, 1, 'const ' + name + ': ' + l.length + ' lines');
    return l[0];
}

module.exports = [
    ['the helper\'s carlogs.js and remote.js are byte-identical to RideTube\'s service', () => {
        ['carlogs.js', 'remote.js', 'LICENSE'].forEach((f) => assert.ok(fs.readFileSync(path.join(CL, f)).equals(fs.readFileSync(path.join(RT, f))),
            f + ' drifted from RideTube: cp native/jap-ridetube-d/' + f + ' native/adam-carlogs-d/' + f + BUMP));
    }],
    ['the helper\'s ytd.js shim: redactLog, its ID_RE and crypto lines as in RideTube\'s ytd.js, and nothing else of it', () => {
        const rt = read(path.join(RT, 'ytd.js')), cl = read(path.join(CL, 'ytd.js'));
        const msg = 'native/adam-carlogs-d/ytd.js drifted: copy function redactLog (and the ID_RE and crypto lines) from native/jap-ridetube-d/ytd.js' + BUMP;
        assert.strictEqual(fn(cl, 'redactLog'), fn(rt, 'redactLog'), msg);
        ['ID_RE', 'crypto'].forEach((k) => assert.strictEqual(constLine(cl, k), constLine(rt, k), msg));
        assert.ok(/module\.exports = \{ redactLog \};\n$/.test(cl) && (cl.match(/^function /gm) || []).length === 1, 'the shim holds redactLog alone');
    }],
    ['carlogsd.js: regOk as carlogs.js has it, mainappRanges and its consts as ytd.js has them', () => {
        const d = read(path.join(CL, 'carlogsd.js')), rt = read(path.join(RT, 'ytd.js')), cl = read(path.join(RT, 'carlogs.js'));
        const msg = (what, from) => 'native/adam-carlogs-d/carlogsd.js: ' + what + ' drifted from native/jap-ridetube-d/' + from + ': copy it again' + BUMP;
        assert.strictEqual(fn(d, 'regOk'), fn(cl, 'regOk'), msg('regOk', 'carlogs.js'));
        assert.strictEqual(constLine(d, 'OAP'), constLine(cl, 'OAP'), msg('the OAP / MGR / REG line', 'carlogs.js'));
        assert.strictEqual(fn(d, 'mainappRanges'), fn(rt, 'mainappRanges'), msg('mainappRanges', 'ytd.js'));
        ['MAX_UID', 'MAINAPPS', 'isId', 'inRanges', 'lines', 'readJson', 'list'].forEach((k) => assert.strictEqual(constLine(d, k), constLine(rt, k), msg(k, 'ytd.js')));
    }],
    ['the app\'s qr.js is byte-identical to RideTube Plus\'s kit/runtime/qr.js', () => {
        assert.ok(fs.readFileSync(path.join(R, 'apps', 'adam_carlogs', 'qr.js')).equals(fs.readFileSync(path.join(R, 'apps', 'ridetube_plus', 'src', 'kit', 'runtime', 'qr.js'))),
            'apps/adam_carlogs/qr.js drifted: cp apps/ridetube_plus/src/kit/runtime/qr.js apps/adam_carlogs/qr.js, then bump apps/adam_carlogs/app.json');
    }]
];
