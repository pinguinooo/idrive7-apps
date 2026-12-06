'use strict';
/* RideTube Plus's Collect logs for Claude page (apps/jap_ridetube/carlogs.js) on Node 8, as the car runs the app: the
 * states the Send logs page has (asks first, Collecting..., then the URL's QR code with the minutes left, Downloaded or
 * why not), the hotspot it waits for, no answer, the service gone, where the HMI runs the screen (no buttons: the menu
 * entry), and the messages it takes from the service (hello's cap asks the state; only a car URL is shown). */
const assert = require('assert');
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'apps', 'ridetube_plus', 'src');
const pageOf = require(path.join(SRC, 'apps', 'jap_ridetube', 'carlogs.js'));
const QR = require(path.join(SRC, 'kit', 'runtime', 'qr.js'));
const HEX = '0123456789abcdef0123456789abcdef';
const URL = 'http://172.16.222.97:8472/#' + HEX;

// the page with a fake service connection and a canvas that records what is drawn
function make(own) {
    const sent = [], x = { sent, ok: true, changes: 0, backs: 0, connected: true, caps: ['carlogs'] };
    const model = { get connected() { return x.connected; }, can: (c) => x.caps.indexOf(c) >= 0 };
    x.page = pageOf({ model, send: (o) => { if (!x.ok) return false; sent.push(o); return true; }, changed: () => { x.changes++; },
        say: (cv, a, b) => { cv.text(a); cv.text(b); }, fit: (cv, s) => s, t: (s) => s, message: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => String(v[k])),
        C: { text: '#f1f1f1', dim: '#aaaaaa', red: '#ff0000', card: '#272727', amber: '#ffd36b' }, QR, focus: () => null,
        X0: 28, TOP: 12, H: 520, W: 1600, OFF: 'The RideTube service (jap-ridetube-d) is not running', OFF2: 'Install it' });
    x.page.onBack = () => { x.backs++; };
    x.draw = () => {
        const cv = { own, extra: 0, texts: [], keys: {}, squares: [],
            text(s) { this.texts.push(s); return 100; }, textWidth: (s, size) => String(s).length * size / 2,
            roundRect() {}, fillRect(px, py, w, h, c) { if (c === '#ffffff' && w === h) this.squares.push(w); },
            target(px, py, w, h, fn, key) { this.keys[key] = fn; } };
        x.page.draw(cv);
        return cv;
    };
    return x;
}

module.exports = [
    ['carlogs page: asks first, Cancel goes back and sends nothing; Collect sends one collect_logs, then Collecting... (Cancel there stops it)', () => {
        const x = make(true);
        x.page.open();
        let cv = x.draw();
        assert.deepStrictEqual(cv.texts.slice(0, 3), ['Collect logs for Claude', 'Collect the car\'s logs into one file for your phone?',
            'Read-only: nothing on the car changes. Addresses and ids are removed first.']);
        assert.deepStrictEqual(Object.keys(cv.keys).sort(), ['carlogs:back', 'carlogs:collect']);
        cv.keys['carlogs:back']();
        assert.deepStrictEqual([x.backs, x.sent], [1, []], 'Cancel: back, nothing sent');
        cv.keys['carlogs:collect']();
        assert.deepStrictEqual(x.sent, [{ cmd: 'collect_logs', on: true }]);
        cv = x.draw();
        assert.ok(cv.texts.indexOf('Collecting...') >= 0 && !cv.keys['carlogs:collect'], 'collecting: ' + cv.texts.join('|'));
        assert.strictEqual(x.page.collect(), false, 'never two at once');
        cv.keys['carlogs:back']();
        assert.deepStrictEqual([x.sent.slice(-1)[0], x.backs], [{ cmd: 'collect_logs', on: false }, 2], 'Cancel while collecting stops it');
    }],
    ['carlogs page: ready with the URL: its QR code, the steps, the minutes left, Close and Turn off; without an address: the hotspot it waits for, the file kept', () => {
        const x = make(true);
        x.page.onMsg({ ev: 'carlogs', state: 'ready', url: URL, expires: 540, size: 1000, files: 20 });
        let cv = x.draw();
        const n = QR.encode(URL).length;
        assert.ok(cv.squares.some((w) => w % (n + 8) === 0 && w / (n + 8) >= 4), 'the QR code of the URL: ' + cv.squares);
        ['1. Connect the phone to the car\'s Wi-Fi hotspot', '2. Scan this code with its camera', '3. Save the file, then send it to Claude',
            'Address 172.16.222.97:8472 · turns off by itself in 9 min'].forEach((s) => assert.ok(cv.texts.indexOf(s) >= 0, s + ': ' + cv.texts.join('|')));
        assert.ok(!cv.texts.some((s) => String(s).indexOf(HEX) >= 0), 'the token never written out');
        assert.deepStrictEqual(Object.keys(cv.keys).sort(), ['carlogs:back', 'carlogs:off']);
        cv.keys['carlogs:back']();
        assert.deepStrictEqual([x.sent, x.backs], [[], 1], 'Close: the share stays on');
        x.page.open();
        assert.strictEqual(x.page.state.state, 'ready', 'opened again: still the code');
        cv.keys['carlogs:off']();
        assert.deepStrictEqual(x.sent, [{ cmd: 'collect_logs', on: false }], 'Turn off');
        x.page.onMsg({ ev: 'carlogs', state: 'ready', url: null, expires: 600 });
        cv = x.draw();
        assert.ok(cv.texts.indexOf('Waiting for the car\'s Wi-Fi hotspot') >= 0 && cv.texts.indexOf('The file is kept for 10 min') >= 0 && !cv.squares.length, cv.texts.join('|'));
        // only a car URL with a token is shown (anything else: no code)
        x.page.onMsg({ ev: 'carlogs', state: 'ready', url: 'http://evil.example/#' + HEX, expires: 600 });
        assert.strictEqual(x.page.state.url, null);
    }],
    ['carlogs page: downloaded; the service\'s reason why not with Try again; no answer in 150 s; the service gone; off asks first again', () => {
        const x = make(true);
        x.page.onMsg({ ev: 'carlogs', state: 'done' });
        let cv = x.draw();
        assert.deepStrictEqual([cv.texts[1], Object.keys(cv.keys)], ['Downloaded. The file is gone from the car.', ['carlogs:back']]);
        x.page.onMsg({ ev: 'carlogs', state: 'error', error: 'the control socket is open to every app' });
        cv = x.draw();
        assert.ok(cv.texts.indexOf('Could not collect the logs: the control socket is open to every app') >= 0 && cv.texts.indexOf('Try again') >= 0 && cv.keys['carlogs:collect'], cv.texts.join('|'));
        assert.ok(x.page.collect() && x.page.state.state === 'collecting');
        x.page.state.at = Date.now() - 151000;
        cv = x.draw();
        assert.ok(cv.texts.indexOf('Could not collect the logs: no answer') >= 0, 'no answer: ' + cv.texts.join('|'));
        x.ok = false;
        assert.ok(!x.page.collect() && /did not answer/.test(x.page.state.error), 'not sent: said');
        x.ok = true;
        x.page.onMsg({ ev: 'carlogs', state: 'ready', url: URL, expires: 60 });
        x.page.down();
        assert.strictEqual(x.page.state.state, 'confirm', 'the service gone: asked first again');
        x.connected = false;
        assert.strictEqual(x.draw().texts[0], 'The RideTube service (jap-ridetube-d) is not running');
        x.connected = true;
        x.page.onMsg({ ev: 'carlogs', state: 'collecting' });
        x.page.onMsg({ ev: 'carlogs', state: 'off' });
        assert.strictEqual(x.page.state.state, 'confirm', 'off: the question again');
        x.caps = [];
        assert.strictEqual(x.page.collect(), false, 'an older service: nothing sent');
    }],
    ['carlogs page: hello\'s cap asks the state; where the HMI runs the screen there are no buttons, the menu entry is said', () => {
        const x = make(false);
        x.page.onMsg({ ev: 'hello', caps: ['remote'] });
        x.page.onMsg({ ev: 'hello', caps: ['remote', 'carlogs'] });
        assert.deepStrictEqual(x.sent, [{ cmd: 'collect_logs' }], 'asked once, with the cap');
        x.page.open();
        let cv = x.draw();
        assert.ok(x.page.asking() && Object.keys(cv.keys).length === 0 && cv.texts.indexOf('To collect them, press Collect logs for Claude in the menu again') >= 0, cv.texts.join('|'));
        x.page.onMsg({ ev: 'carlogs', state: 'ready', url: URL, expires: 600 });
        cv = x.draw();
        assert.ok(!x.page.asking() && Object.keys(cv.keys).length === 0 && cv.texts.indexOf('To collect them, press Collect logs for Claude in the menu again') < 0, 'a share on: nothing to press');
    }]
];
