'use strict';
/* heatsoak.js (0.4.7, ported from M Track 0.1.8 with its tests): the HEAT SOAK rule (ours): the car pulling power back on a hard pull, against this drive's own earlier pulls
 * in the same gear and rpm band. Pure traces at 100 ms of simulated monotonic time: normal pulls never fire; a sagging
 * pull fires after the hold and clears after a recovered pull; shifts, a DSC cut, a corner, a lift, part throttle, a
 * start-stop stop (KB-ANY-231), a cold engine, the first pull, another gear, uphill, dropouts and wheelspin never fire;
 * a clock that went back (KB-ANY-204), a long off, the hysteresis, minOn, idle and the reference's decay. */
const assert = require('assert');
const HS = require('../../apps/adam_shiftlights/heatsoak');
const H = require('../../apps/adam_shiftlights/config').heatSoak;

const DT = 100;
const RATIO = { 2: 80, 3: 51, 4: 41, 5: 33, 6: 27 };           // rpm per km/h in each gear (a simulated car)
const TQ = (rpm) => (rpm < 5000 ? 500 : 500 * 5000 / rpm);     // full-pedal torque (Nm): flat, then falling with power
/** A full-pedal pull, a sample every 100 ms: o.k scales the torque (a number, or fn(i, rpm)); o.map(sample, i) edits one. */
function pull(o) {
    o = Object.assign({ gear: 3, from: 3000, to: 5500, rate: 800, k: 1, pedal: 100, oil: 105, gLat: 0 }, o || {});
    const out = [];
    for (let rpm = o.from, i = 0; rpm <= o.to; rpm += o.rate * DT / 1000, i++) {
        const k = typeof o.k === 'function' ? o.k(i, rpm) : o.k;
        const x = { pedal: o.pedal, rpm, torque: TQ(rpm) * k, boost: 1.2 * k, gear: o.gear, kmh: rpm / RATIO[o.gear], oil: o.oil, gLat: o.gLat };
        out.push(o.map ? o.map(x, i) : x);
    }
    return out;
}
const rep = (x, ms) => Array.from({ length: Math.round(ms / DT) }, () => Object.assign({}, x));
const cruise = (ms) => rep({ pedal: 20, rpm: 2000, torque: 120, boost: 0.2, gear: 6, kmh: 74, oil: 105, gLat: 0 }, ms);
// an auto start-stop stop: rpm 0, the engine unit awake, every reading zero (temperatures raw 0 = -48 C)
const stop = (ms) => rep({ pedal: 0, rpm: 0, torque: 0, boost: 0, gear: 0, kmh: 0, oil: -48, gLat: 0 }, ms);
/** n normal pulls, each followed by 5 s of cruise: the drive's references. */
const refPulls = (n, o) => { let a = []; for (let i = 0; i < n; i++) a = a.concat(pull(o), cruise(5000)); return a; };
/** Feeds samples from state st at time t; evs: every event with its time. */
function drive(st, t, list) {
    const evs = [];
    list.forEach((x) => { st = HS.step(st, x, t, H); if (st.ev) evs.push(Object.assign({ t }, st.ev)); t += DT; });
    return { st, t, evs };
}
const ons = (r) => r.evs.filter((e) => e.kind === 'on');
/** Three reference pulls in 3rd, then one hot pull at 78 % torque: on. Returns the run, the hot pull's start time and the on event. */
function hot() {
    const r0 = drive(null, 0, refPulls(3));
    const r = drive(r0.st, r0.t, pull({ k: 0.78 }));
    assert.strictEqual(ons(r).length, 1, 'the hot pull turns it on');
    return { st: r.st, t: r.t, t0: r0.t, on: ons(r)[0] };
}

module.exports = [
    ['heat soak: ten normal pulls in 3rd and 4th (torque falling with rpm over 5,000) never fire', () => {
        const r = drive(null, 0, refPulls(5).concat(refPulls(5, { gear: 4, rate: 600 })));
        assert.deepStrictEqual(r.evs, []);
        assert.ok(Object.keys(r.st.refs).length >= 8, 'references learned: ' + Object.keys(r.st.refs));
    }],
    ['heat soak: a hot pull at 78 % torque fires 2.0 s after its first qualifying sample (settle 0.8 s), with the numbers it used', () => {
        const h = hot();
        assert.strictEqual(h.on.t - h.t0, H.settleMs + H.onHoldMs, 'on at ' + (h.on.t - h.t0));
        assert.strictEqual(h.on.why, 'sag');
        assert.strictEqual(h.on.heldMs, H.onHoldMs);
        assert.strictEqual(h.on.gear, 3);
        assert.ok(Math.abs(h.on.tq / h.on.refTq - 0.78) < 0.02, h.on.tq + ' of ' + h.on.refTq);
        assert.ok(h.on.boost < h.on.refBoost && h.on.refBoost > 1.1, 'boost ' + h.on.boost + ' of ' + h.on.refBoost);
        assert.ok(h.on.rpm > 5000 && h.on.pedal === 100 && h.on.oil === 105);
    }],
    ['heat soak: off only after minOn, on a recovered pull (98 %) held 1.5 s; a pull at sag 10 % (hysteresis) does not clear', () => {
        const h = hot();
        let r = drive(h.st, h.t, cruise(2000).concat(pull({ k: 0.98 })));
        assert.ok(r.st.on && r.evs.length === 0, 'cleared before minOn: ' + JSON.stringify(r.evs));
        r = drive(r.st, r.t, cruise(H.minOnMs).concat(pull({ k: 0.9 }), cruise(5000), pull({ k: 0.9, to: 5000 })));
        assert.ok(r.st.on && r.evs.length === 0, 'a 10 % sag cleared it: ' + JSON.stringify(r.evs));
        const t1 = r.t;
        r = drive(r.st, r.t, cruise(5000).concat(pull({ k: 0.98 })));
        assert.deepStrictEqual(r.evs.map((e) => [e.kind, e.why, e.t - t1]), [['off', 'recovered', 5000 + H.settleMs + H.clearHoldMs]]);
        assert.strictEqual(r.st.on, false);
    }],
    ['heat soak: a shift mid-pull (3rd to 4th, rpm 5,500 to 4,000 in 300 ms, torque 0 for 250 ms) never fires and never lowers a reference', () => {
        const shift = pull({ to: 5500 }).concat(rep({ pedal: 100, rpm: 5000, torque: 0, boost: 1, gear: 3, kmh: 5500 / 51, oil: 105, gLat: 0 }, 100),
            rep({ pedal: 100, rpm: 4500, torque: 0, boost: 1, gear: 4, kmh: 5500 / 51, oil: 105, gLat: 0 }, 200), pull({ gear: 4, from: 4000, to: 5500, rate: 600 }), cruise(5000));
        let a = refPulls(3).concat(refPulls(3, { gear: 4, from: 4000, rate: 600 }));
        for (let i = 0; i < 6; i++) a = a.concat(shift);
        const r = drive(null, 0, a);
        assert.deepStrictEqual(r.evs, []);
        Object.keys(r.st.refs).forEach((k) => assert.ok(r.st.refs[k].tq > 440, k + ': ' + r.st.refs[k].tq));
    }],
    ['heat soak: the first sample of a shift\'s rpm drop (200 rpm in 100 ms, ratio still within 10 %) or the gear field changing ends the stretch and the hold', () => {
        const h = drive(null, 0, refPulls(3));
        let r = drive(h.st, h.t, pull({ k: 0.78, to: 4800 }));
        assert.ok(r.st.run && r.st.sagSince !== null, 'holding');
        r = drive(r.st, r.t, [{ pedal: 100, rpm: 4600, torque: 0, boost: 1, gear: 3, kmh: 4800 / 51, oil: 105, gLat: 0 }]);
        assert.strictEqual(r.st.sagSince, null);
        assert.strictEqual(r.st.run.since, r.t - DT, 'a new stretch');
        // the car's gear field changing before the rpm falls (3 to 4 at 4,800 rpm) ends it too
        r = drive(h.st, h.t, pull({ k: 0.78, to: 4800 }));
        r = drive(r.st, r.t, [{ pedal: 100, rpm: 4880, torque: 390, boost: 1, gear: 4, kmh: 4880 / 51, oil: 105, gLat: 0 }]);
        assert.strictEqual(r.st.sagSince, null, 'gear change');
        assert.strictEqual(r.st.run.since, r.t - DT, 'a new stretch on the gear change');
    }],
    ['heat soak: a DSC-style cut (torque -40 % for 600 ms) on every pull never fires; a sagging pull with |gLat| 0.5 (a corner) never fires', () => {
        const dsc = (i) => (i >= 12 && i < 18 ? 0.6 : 1);
        let r = drive(null, 0, refPulls(3).concat(refPulls(6, { k: dsc })));
        assert.deepStrictEqual(r.evs, []);
        r = drive(r.st, r.t, pull({ k: 0.78, gLat: 0.5 }).concat(pull({ k: 0.78, gLat: -0.5 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: part throttle (pedal 60) with a sag never fires; the pedal held hard for under 0.8 s at a time never builds a reference', () => {
        let r = drive(null, 0, refPulls(3).concat(refPulls(3, { k: 0.6, pedal: 60 })));
        assert.deepStrictEqual(r.evs, []);
        r = drive(null, 0, refPulls(4, { map: (x, i) => (i % 8 === 7 ? Object.assign({}, x, { pedal: 80 }) : x) }));
        assert.deepStrictEqual(r.st.refs, {}, 'learned from 0.7 s bursts');
    }],
    ['heat soak: an auto start-stop stop (30 s at rpm 0, every reading zero) keeps the references and an on mark (KB-ANY-231)', () => {
        let r = drive(null, 0, refPulls(3).concat(stop(30000)));
        assert.ok(Object.keys(r.st.refs).length >= 4, 'references kept');
        r = drive(r.st, r.t, cruise(3000).concat(pull({ k: 0.78 })));
        assert.strictEqual(ons(r).length, 1, 'the sag after the restart fires');
        r = drive(r.st, r.t, cruise(2000).concat(stop(30000), cruise(3000)));
        assert.ok(r.st.on && r.evs.length === 0, 'the stop cleared it: ' + JSON.stringify(r.evs));
    }],
    ['heat soak: below the power band (1,500 to 2,400 rpm in 6th) never counts, so its sag never fires', () => {
        const low = { gear: 6, from: 1500, to: 2400, rate: 200 };
        const r = drive(null, 0, refPulls(3, low).concat(pull(Object.assign({ k: 0.7 }, low))));
        assert.deepStrictEqual(r.evs, []);
        assert.deepStrictEqual(r.st.refs, {});
    }],
    ['heat soak: a cold engine (oil 70 C) with a sag never fires', () => {
        const r = drive(null, 0, refPulls(3).concat(pull({ k: 0.78, oil: 70 }), cruise(5000), pull({ k: 0.78, oil: 89 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: the first pull of a drive never fires, nor a sag after a single reference pull (refMinMs)', () => {
        let r = drive(null, 0, pull({ k: 0.78 }));
        assert.deepStrictEqual(r.evs, []);
        r = drive(null, 0, refPulls(1).concat(pull({ k: 0.78 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: another gear (4th, no reference there) with less torque than 3rd\'s reference never fires', () => {
        const r = drive(null, 0, refPulls(3).concat(pull({ gear: 4, k: 0.78, rate: 600 }), cruise(3000), pull({ gear: 4, k: 0.78, rate: 600 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: uphill (the same torque, rpm rising at 300 rpm/s) never fires', () => {
        const r = drive(null, 0, refPulls(3).concat(refPulls(3, { rate: 300 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: each input NaN, null or missing for 1 s mid-hold resets the hold and never fires; no pedal all drive never fires', () => {
        ['pedal', 'rpm', 'torque', 'gear', 'kmh', 'oil'].forEach((f) => [NaN, null, undefined].forEach((bad) => {
            const gap = (x, i) => (i >= 12 && i < 22 ? Object.assign({}, x, { [f]: bad }) : x);
            const r = drive(null, 0, refPulls(3, { gear: 4, rate: 600 }).concat(pull({ gear: 4, k: 0.78, rate: 600, map: gap })));
            assert.deepStrictEqual(r.evs, [], f + ' ' + bad);
        }));
        const r = drive(null, 0, refPulls(3, { pedal: undefined }).concat(pull({ k: 0.78, pedal: undefined })));
        assert.deepStrictEqual(r.evs, []);
        assert.deepStrictEqual(r.st.refs, {});
    }],
    ['heat soak: wheelspin (the speed reading jumping 15 % every 300 ms) with torque cut to 70 % never fires', () => {
        const spin = (x, i) => (Math.floor(i / 3) % 2 ? Object.assign({}, x, { kmh: x.kmh * 0.85 }) : x);
        const r = drive(null, 0, refPulls(3, { gear: 4, rate: 600 }).concat(pull({ gear: 4, k: 0.7, rate: 600, map: spin })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: a clock that went back an hour keeps on and the references, resets the hold and minOn; a recovery after it clears', () => {
        const h = hot();
        let r = drive(h.st, h.t - 3600000, [cruise(100)[0]]);
        assert.ok(r.st.on, 'on kept');
        assert.deepStrictEqual(Object.keys(r.st.refs), Object.keys(h.st.refs));
        assert.strictEqual(r.st.run, null);
        assert.strictEqual(r.st.onAt, h.t - 3600000);
        r = drive(r.st, r.t, cruise(H.minOnMs).concat(pull({ k: 0.98 })));
        assert.deepStrictEqual(r.evs.map((e) => e.why), ['recovered']);
        // a hold under way, then the clock back: the hold starts again
        const h2 = drive(null, 0, refPulls(3));
        r = drive(h2.st, h2.t, pull({ k: 0.78, to: 4600 }));
        assert.notStrictEqual(r.st.sagSince, null);
        r = drive(r.st, r.t - 3600000, pull({ k: 0.78, from: 4680, to: 5500 }));
        assert.deepStrictEqual(r.evs, []);
        assert.doesNotThrow(() => HS.step({ on: true, t: 5 }, null, 1, H));
        assert.doesNotThrow(() => HS.step(null, { rpm: 'x', torque: {}, pedal: [] }, 0, H));
    }],
    ['heat soak: 10 minutes without rpm 300 (a real stop) forgets the references; the next sag pull does not fire', () => {
        const h = hot();
        let r = drive(h.st, h.t, stop(H.offResetMs - DT));
        assert.deepStrictEqual(r.evs.map((e) => e.why), ['idle'], 'idle clears the mark first');
        assert.deepStrictEqual(Object.keys(r.st.refs), Object.keys(h.st.refs), 'references kept until the full 10 min');
        r = drive(r.st, r.t, stop(2 * DT));
        assert.deepStrictEqual(r.st.refs, {});
        r = drive(r.st, r.t, cruise(3000).concat(pull({ k: 0.78 })));
        assert.deepStrictEqual(r.evs, []);
    }],
    ['heat soak: no hard pull for 2 minutes clears it (idle); the reference fades only 0.2 %/min: after 30 min a 22 % sag still fires', () => {
        const h = hot();
        let r = drive(h.st, h.t, cruise(H.idleClearMs + 2000));
        assert.deepStrictEqual(r.evs.map((e) => e.why), ['idle']);
        r = drive(null, 0, refPulls(3).concat(cruise(1800000), pull({ k: 0.78 })));
        assert.strictEqual(ons(r).length, 1);
    }],
    ['heat soak: step never changes prev', () => {
        const h = hot(), before = JSON.stringify(h.st);
        drive(h.st, h.t, pull({ k: 0.98 }).concat(stop(1000)));
        assert.strictEqual(JSON.stringify(h.st), before);
    }],
];
