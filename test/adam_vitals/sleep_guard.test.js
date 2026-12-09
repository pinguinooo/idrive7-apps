'use strict';
/* Engine Vitals on the kit's real diag.js and dids.js (main_flow's harness, o.diag): the sleep guard stops every
 * engine and gearbox request 60 s after the car is off or locked, they resume when the car is used again, and an
 * auto start-stop stop at a light (rpm 0, all-zero replies, the engine unit awake) never stops them (KB-ANY-231). */
const assert = require('assert');
const path = require('path');
const { start, wait, errors } = require('./main_flow.test.js').harness;

const DIAG = path.join(__dirname, '..', '..', 'kit', 'runtime', 'diag.js');
const LC = 'de.bmw.infotainment.lifecycle.lifecycle.Lifecycle', VC = 'de.bmw.infrastructure.VehicleCondition';
const realNow = Date.now;

/** The app on the real link with the guard clock in hand; fn(r, g) runs with the Fuel page on screen (fast reads). */
async function guarded(fn) {
    const D = require(DIAG);                      // the instance main.js gets (start() keeps it cached with o.diag)
    const realClock = D.Diag.clock;
    let gnow = 5e6, skew = 0;
    D.Diag.clock = () => gnow;
    Date.now = () => realNow() + skew;
    try {
        const r = await start({ units: 'us', showWarmup: false }, { diag: true });
        let n = 0;
        const g = {
            add: (ms) => { gnow += ms; },
            skew: (ms) => { skew += ms; },
            power: (v) => r.handlers[LC].powerStateDetailed(v),
            state: (v) => r.handlers[VC].VehicleCondition({ statusConditionVehicle: v }),
            noCrc: (v) => r.handlers[VC].vehicleConditionNoCrc({ statusConditionVehicle: v }),
            /** requests sent in ms of real time, the Fuel page drawn throughout */
            count: async (ms) => {
                const before = r.tasu.sent;
                const end = realNow() + ms;
                while (realNow() < end) { if (n++ % 2 === 0) { await r.clicks.tab(2); await r.draw(); } await wait(100); }
                return r.tasu.sent - before;
            },
            lines: (re) => r.lines.filter((l) => re.test(l)).length,
        };
        for (let i = 0; i < 40 && !(r.handlers[LC] && r.handlers[VC]); i++) await wait(25);
        assert(r.handlers[LC] && r.handlers[VC], 'the guard watches the power mode and the car state');
        assert((await g.count(2000)) > 0, 'reads go out at the start');
        await fn(r, g);
        assert.deepStrictEqual(errors(r), [], 'no ERR lines');
    } finally {
        D.Diag.clock = realClock;
        Date.now = realNow;
    }
}

module.exports = [
    ['driving, then an auto start-stop stop at a light (rpm 0, all-zero replies, state 10, head unit on and off): reads never stop', () => guarded(async (r, g) => {
        g.power('FULL_ON_USER_ON'); g.state('FAHREN');
        r.rpm(2500); r.torque(400); r.speed(60);
        assert((await g.count(1500)) > 0, 'driving');
        r.rpm(5200); g.skew(20000);                                 // 20 s hard
        r.rpm(0); r.speed(0); g.add(5 * 60000);                     // stopped at a light, 5 min of guard clock
        assert((await g.count(1500)) > 0, 'start-stop stop: still reading');
        g.power('COMMUNICATION_MODE_USER_OFF'); g.add(5 * 60000);   // the head unit switched off at the light, state still 10
        assert((await g.count(1500)) > 0, 'start-stop stop, head unit off: still reading');
        r.rpm(900); g.power('FULL_ON_USER_ON');
        assert((await g.count(1500)) > 0, 'engine restarted');
        assert.strictEqual(g.lines(/sleep guard: requests stopped/), 0, 'never stopped');
    })],
    ['car off (state 5, head unit off): reads go on for the grace, none after 60 s, and resume when the ignition goes on', () => guarded(async (r, g) => {
        g.power('FULL_ON_USER_ON'); g.state('FAHREN');
        r.rpm(0); g.state('WOHNEN'); g.power('COMMUNICATION_MODE_USER_OFF');
        g.add(30000);
        assert((await g.count(1500)) > 0, '30 s after: still reading');
        g.add(31000);
        await g.count(600);                                         // a read already on the wire finishes
        assert.strictEqual(await g.count(2500), 0, '61 s after: nothing sent');
        assert.strictEqual(g.lines(/^sleep guard: requests stopped \(the head unit is off\) so the car can sleep$/), 1, 'one stopped line');
        g.state('PRUEFEN_ANALYSE_DIAGNOSE'); g.skew(31000);         // ignition on, head unit still off; past the read back-off
        assert((await g.count(2500)) > 0, 'ignition on: reads resume');
        assert(r.lines.some((l) => /^sleep guard: requests resumed \([1-9]\d* held\)$/.test(l)), 'resumed line with the count held');
    })],
    ['locked and left (the copy without a CRC only, head unit on): none after 60 s, the wall clock set back an hour changes nothing; someone in the car resumes', () => guarded(async (r, g) => {
        g.power('FULL_ON_USER_ON');
        g.noCrc('PARKEN_BN_IO');
        g.add(61000);
        await g.count(600);
        assert.strictEqual(await g.count(2000), 0, 'locked 61 s: nothing sent');
        assert.strictEqual(g.lines(/^sleep guard: requests stopped \(the car is locked and left\) so the car can sleep$/), 1);
        g.skew(-3600e3);
        assert.strictEqual(await g.count(1500), 0, 'wall clock back an hour: still nothing');
        g.skew(3600e3 + 31000);
        g.noCrc('WOHNEN');
        assert((await g.count(2500)) > 0, 'someone in the car: reads resume');
    })],
    ['neither signal sent: reads go on as before, 10 min later too', () => guarded(async (r, g) => {
        g.add(10 * 60000);
        assert((await g.count(2000)) > 0, 'still reading');
        assert.strictEqual(g.lines(/sleep guard/), 0, 'nothing from the guard');
    })],
];
