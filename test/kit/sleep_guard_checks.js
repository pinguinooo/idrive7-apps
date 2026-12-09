'use strict';
/* The sleep guard's checks (kit/runtime/diag.js + condition.js), on a fake signals object and a fake guard clock.
 * run(diagPath, conditionPath) rejects on the first failed check; diag_sleep_guard.test.js runs it on the kit,
 * diag_sleep_guard_mutant.test.js on mutated copies (each must fail). Not a .test.js: test/run.js skips it. */
const assert = require('assert');

const LC = 'de.bmw.infotainment.lifecycle.lifecycle.Lifecycle@Front';
const VC = 'de.bmw.infrastructure.VehicleCondition@1';
const tick = () => new Promise((res) => setImmediate(res));

function fakeSignals(withWatch) {
    const s = { sent: 0, watched: {}, onResp: null };
    s.proxy = () => Promise.resolve({});
    s.on = (p, ev, fn) => { if (ev === 'sendTasuResponse') s.onResp = fn; return Promise.resolve(); };
    s.onAvailable = (p, fn) => { fn(true); return Promise.resolve(); };
    s.call = (p, method, params) => {
        if (method === 'sendTasuRequest') {
            s.sent++;
            // a positive reply at once: 9-byte header, [6] = the unit, then sid + 0x40, the request echoed
            const reply = [0, 0, 0, 0, 0, 0, params.targetAddress, 0, 0, params.serviceID + 0x40].concat(Array.prototype.slice.call(params.udsData), [0, 0]);
            setImmediate(() => s.onResp && s.onResp({ errorCode: 'NO_ERROR', udsResponse: Buffer.from(reply) }));
        }
        return Promise.resolve('NO_ERROR');
    };
    if (withWatch !== false) s.watch = (iface, inst, handlers) => { s.watched[iface + '@' + inst] = handlers; return Promise.resolve({ iface, available: true }); };
    return s;
}

async function run(diagPath, conditionPath) {
    [diagPath, conditionPath].forEach((p) => { delete require.cache[require.resolve(p)]; });
    const C = require(conditionPath);
    const D = require(diagPath);
    const Diag = D.Diag;
    const realClock = Diag.clock;
    const realNow = Date.now;
    let now = 1000000;
    const mk = async (withWatch) => {
        const lines = [];
        const log = { info: (m) => lines.push(m), warn: (m) => lines.push('WARN ' + m), error: (m) => lines.push('ERR ' + m), debug() {} };
        const sig = fakeSignals(withWatch);
        const d = new Diag(sig, log);
        d.quiet = true;
        await d.init(); await tick();
        const fire = (key, field, v) => { const h = sig.watched[key]; assert(h && h[field], 'watched ' + key + '.' + field); h[field](v); };
        return {
            d, lines, sig,
            state: (n) => fire(VC, 'VehicleCondition', { statusConditionVehicle: n }),
            noCrc: (v) => fire(VC, 'vehicleConditionNoCrc', v),
            power: (v) => fire(LC, 'powerStateDetailed', v),
            /** requests that reached the transport for one physical() and one functional() */
            ask: async () => {
                const before = sig.sent;
                const a = await d.physical(0x12, 0x22, [0x58, 0x0F], 200);
                const b = await d.functional(0x22, [0xF1, 0x50], { idleMs: 5, maxMs: 200 });
                return { n: sig.sent - before, a, b };
            },
            count: (re) => lines.filter((l) => re.test(l)).length,
        };
    };
    const sent = async (t, why) => { const r = await t.ask(); assert.strictEqual(r.n, 2, why + ': both requests sent'); return r; };
    const held = async (t, why) => {
        const r = await t.ask();
        assert.strictEqual(r.n, 0, why + ': nothing sent');
        assert.strictEqual(r.a, null, why + ': physical() answers null');
        assert(r.b instanceof Map && r.b.size === 0, why + ': functional() answers an empty Map');
        return r;
    };
    Diag.clock = () => now;
    try {
        let t = await mk();
        await sent(t, 'nothing said');
        now += 10 * 60000;
        await sent(t, 'nothing said, 10 min later');

        // locked and left: sent inside the grace, nothing after it; one "stopped" line; WOHNEN resumes
        t = await mk();
        t.state('PARKEN_BN_IO');
        now += 30000; await sent(t, 'locked, 30 s');
        now += 31000; await held(t, 'locked, 61 s');
        await held(t, 'locked, again');
        assert.strictEqual(t.count(/^sleep guard: requests stopped \(the car is locked and left\) so the car can sleep$/), 1, 'one stopped line');
        t.state('WOHNEN');
        await sent(t, 'someone in the car');
        assert.strictEqual(t.count(/^sleep guard: requests resumed \(4 held\)$/), 1, 'resumed with the count held');
        assert(t.count(/^sleep guard: the car's state 2$/) === 1 && t.count(/^sleep guard: the car's state 5$/) === 1, 'state lines');

        // the copy without a CRC alone parks; the partial networks alone never do
        t = await mk();
        t.noCrc({ statusConditionVehicle: 'STANDFUNKTIONEN_KUNDE_NICHT_IM_FZG' });
        now += 61000; await held(t, 'NoCrc copy parked');
        t = await mk();
        t.noCrc({ controlBasePartialNetworks: 'KEINE_KOMMUNIKATION' });
        t.state({});
        now += 61000; await sent(t, 'partial networks only');

        // head unit off with someone in the car (state 5): grace, then held; on again resumes
        t = await mk();
        t.state(5); t.power('COMMUNICATION_MODE_USER_OFF');
        now += 59000; await sent(t, 'head unit off, 59 s');
        now += 2000; await held(t, 'head unit off, 61 s');
        assert.strictEqual(t.count(/^sleep guard: requests stopped \(the head unit is off\) so the car can sleep$/), 1, 'stopped line (head unit)');
        t.power('FULL_ON_USER_ON');
        await sent(t, 'head unit on again');
        assert.strictEqual(t.count(/^sleep guard: requests resumed \(\d+ held\)$/), 1, 'resumed line (head unit)');

        // the screen off with the ignition on or the engine running stops nothing
        for (const st of [10, 7]) {
            t = await mk();
            t.state(st); t.power('SLEEPDELAY_MODE_USER_OFF');
            now += 61000; await sent(t, 'screen off, state ' + st);
            now += 10 * 60000; await sent(t, 'screen off, state ' + st + ', 10 min');
        }
        // the screen off for a 10 min drive, then the ignition off: a full grace from the ignition going off
        t = await mk();
        t.state(10); t.power('COMMUNICATION_MODE_USER_OFF');
        now += 10 * 60000; await sent(t, 'screen off, driving');
        t.state(5);
        now += 59000; await sent(t, 'ignition off 59 s after a drive with the screen off');
        now += 2000; await held(t, 'ignition off 61 s after a drive with the screen off');

        // power values: on, 255 (invalid) changes nothing, a struct counts
        t = await mk();
        t.power('FULL_ON_USER_ON'); now += 61000; await sent(t, 'FULL_ON_USER_ON');
        t.power(255); now += 61000; await sent(t, 'power 255');
        t.power({ powerStateDetailed: 'SLEEPDELAY_MODE_USER_OFF' });
        now += 61000; await held(t, 'struct SLEEPDELAY_MODE_USER_OFF');

        // KB-ANY-231: an auto start-stop stop (head unit on, engine unit awake, rpm 0, state 10) never holds
        t = await mk();
        t.power('FULL_ON_USER_ON'); t.state('FAHREN');
        for (let i = 0; i < 20; i++) { now += 30000; await sent(t, 'start-stop stop, ' + (i + 1) * 30 + ' s'); }
        assert.strictEqual(t.count(/requests stopped/), 0, 'no stopped line at a start-stop stop');

        // the wall clock set back an hour while held: still held (the guard's clock is monotonic)
        t = await mk();
        t.state(2); now += 61000; await held(t, 'locked');
        Date.now = () => realNow() - 3600e3;
        await held(t, 'locked, wall clock back an hour');
        Date.now = realNow;

        // signals without watch: as before
        t = await mk(false);
        now += 10 * 60000; await sent(t, 'no watch');

        // value tables
        assert.strictEqual(C.powerOn('FULL_ON_USER_ON'), true);
        assert.strictEqual(C.powerOn(99), true);
        assert.strictEqual(C.powerOn('WELCOME_SCREEN'), true);
        assert.strictEqual(C.powerOn('COMMUNICATION_MODE_USER_OFF'), false);
        assert.strictEqual(C.powerOn(0), false);
        assert.strictEqual(C.powerOn({ powerStateDetailed: 9 }), false);
        assert.strictEqual(C.powerOn(255), undefined);
        assert.strictEqual(C.powerOn('NOPE'), undefined);
        assert.strictEqual(C.powerOn(42), undefined);
        assert.strictEqual(C.powerOn(null), undefined);
        [1, 2, 3].forEach((n) => assert.strictEqual(C.isParked(n), true, 'parked ' + n));
        [undefined, 5, 7, 8, 10, 12].forEach((n) => assert.strictEqual(C.isParked(n), false, 'not parked ' + n));
        assert.strictEqual(C.fromValue({ controlBasePartialNetworks: 'KEINE_KOMMUNIKATION' }, true), undefined, 'strict never guesses');
        assert.strictEqual(C.fromValue({ controlBasePartialNetworks: 'KEINE_KOMMUNIKATION' }, false), 1);
    } finally {
        Diag.clock = realClock;
        Date.now = realNow;
    }

    // the real clock: a hold survives the wall clock set back an hour (Date.now would lift it)
    const t = await mk();
    t.power('COMMUNICATION_MODE_USER_OFF');
    t.d.offAt -= 61000;
    await held(t, 'real clock, head unit off 61 s');
    Date.now = () => realNow() - 3600e3;
    try { await held(t, 'real clock, wall clock back an hour'); } finally { Date.now = realNow; }
    assert.strictEqual(t.lines.filter((l) => /^(ERR|WARN) /.test(l)).length, 0, 'no warnings: ' + t.lines.join(' / '));
}

module.exports = { run };
