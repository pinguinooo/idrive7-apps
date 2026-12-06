'use strict';
/* apps/adam_carlogs/qr.js (a byte-identical copy of RideTube Plus's kit/runtime/qr.js, sync.test.js) on Node 8, against
 * the same reference matrices as the fork's kit/tools/test_qr.js (read from that file, not copied): versions 1-4, the
 * auto mask, the 62-byte limit, and draw() using fillRect alone (both kit surfaces have it, KB-ANY-198). */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { encode, draw } = require('../../apps/adam_carlogs/qr');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'apps', 'ridetube_plus', 'src', 'kit', 'tools', 'test_qr.js'), 'utf8');
const REF = JSON.parse(JSON.stringify(vm.runInNewContext(SRC.slice(SRC.indexOf('const REF = ') + 12, SRC.indexOf('];\n', SRC.indexOf('const REF = ')) + 1))));   // (this context's arrays: deepStrictEqual compares prototypes)
const toHex = (m) => m.map((r) => { const b = r.map((c) => (c ? '1' : '0')).join('') + '000'; let h = ''; for (let i = 0; i + 4 <= b.length; i += 4) h += parseInt(b.slice(i, i + 4), 2).toString(16); return h; });

module.exports = [
    ['versions 1-4 match the reference encoder, the auto mask, the length limit', () => {
        assert.strictEqual(REF.length, 4);
        REF.forEach((r) => {
            const m = encode(r[0], { mask: r[1] });
            assert.strictEqual(m.length, 17 + 4 * r[2], r[0] + ': version ' + r[2]);
            assert.deepStrictEqual(toHex(m), r[3], r[0] + ' mask ' + r[1]);
        });
        assert.deepStrictEqual(toHex(encode('https://www.google.com/device')), REF[2][3], 'auto mask');
        assert.strictEqual(encode('x'.repeat(62)).length, 33, '62 bytes: version 4');
        assert.throws(() => encode('x'.repeat(63)), /too long/);
        // the longest address the helper can say fits: http://255.255.255.255:8473/#<32 hex>
        assert.strictEqual(encode('http://255.255.255.255:8473/#' + 'f'.repeat(32)).length, 33);
    }],
    ['draw: a white square with its quiet zone, every dark module once, fillRect and nothing else', () => {
        const rects = [], other = [];
        const cv = new Proxy({}, { get: (t, k) => (k === 'fillRect' ? (x, y, w, h, c) => rects.push({ x, y, w, h, c }) : () => other.push(k)) });
        const side = draw(cv, 'https://www.google.com/device', 100, 50, 8);
        assert.deepStrictEqual(other, [], 'only fillRect');
        assert.strictEqual(side, (29 + 8) * 8);
        assert.deepStrictEqual(rects[0], { x: 100, y: 50, w: side, h: side, c: '#ffffff' });
        const dark = rects.slice(1), m = encode('https://www.google.com/device');
        assert.ok(dark.every((r) => r.c === '#000000' && r.x >= 132 && r.y >= 82 && r.x + r.w <= 100 + side - 32 && r.h === 8));
        assert.strictEqual(dark.reduce((a, r) => a + r.w / 8, 0), m.reduce((a, r) => a + r.filter(Boolean).length, 0));
    }]
];
