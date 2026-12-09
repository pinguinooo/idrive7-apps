'use strict';
/* 0.4.7 the boost fill's follower (logic.makeFollower with config.js boostBar), simulated as main.js runs it: a step on every
 * boost notification and every minStepMs while it has not landed (the ease timer). A ramp of 0 to 20 psi over 1.5 s, fed at
 * 5, 10 and 20 Hz: the fill reaches 50 % and 90 % of the ramp end within 150 ms of the fed value doing so (10 and 20 Hz), never
 * passes the fed value, lands on it, and eases down after a drop. Prints the measured lags (the README's numbers). */
const assert = require('assert');
const L = require('../../apps/adam_shiftlights/logic');
const cfg = L.validateConfig(require('../../apps/adam_shiftlights/config')).cfg;

/** One run: the fed value (0..1 of the bar) and the fill over time, 1 ms resolution. */
function sim(hz) {
    const B = cfg.boostBar, f = L.makeFollower(B), period = 1000 / hz, rampMs = 1500, top = 20 / 30;
    const ramp = (t) => Math.min(top, Math.max(0, t / rampMs * top));
    let fed = 0, y = f(0, 0), nextFeed = period, nextStep = null;
    const out = [];
    for (let t = 1; t <= 3000; t++) {
        let stepNow = false;
        if (t >= nextFeed) { fed = t >= 2200 ? 0.1 : ramp(t); nextFeed += period; stepNow = true; }      // a drop at 2.2 s
        if (nextStep !== null && t >= nextStep) { stepNow = true; nextStep = null; }
        if (stepNow) {
            y = f(fed, t);
            if (!f.settled() && nextStep === null) nextStep = t + B.minStepMs;
        }
        out.push({ t, fed, y });
    }
    return out;
}
const firstAt = (rows, key, v) => { const r = rows.filter((x) => x[key] >= v - 1e-9)[0]; return r ? r.t : null; };

module.exports = [
    ['0.4.7 follower: at 10 and 20 Hz boost updates the fill trails the fed value by 150 ms or less (50 % and 90 %), never passes it, lands, eases down', () => {
        const top = 20 / 30, report = [];
        [5, 10, 20].forEach((hz) => {
            const rows = sim(hz), rise = rows.filter((x) => x.t < 2200);
            const lag = [0.5, 0.9].map((p) => firstAt(rise, 'y', p * top) - firstAt(rise, 'fed', p * top));
            report.push(hz + ' Hz: lag ' + lag.join(' / ') + ' ms');
            rows.forEach((x) => assert.ok(x.t >= 2200 || x.y <= x.fed + 1e-12, hz + ' Hz: past the fed value at ' + x.t));
            if (hz >= 10) lag.forEach((l) => assert.ok(l >= 0 && l <= 150, hz + ' Hz lag ' + l));
            const atTop = rows.filter((x) => x.t > 1500 + 1000 / hz + 300 && x.t < 2200);
            assert.ok(atTop.every((x) => x.y === top), hz + ' Hz: landed on the top');
            const down = rows.filter((x) => x.t >= 2200);
            assert.ok(down.some((x) => x.y > 0.1 && x.y < top), hz + ' Hz: eased down');
            assert.ok(down.every((x, i) => !i || x.y <= down[i - 1].y) && down[down.length - 1].y === 0.1, hz + ' Hz: down to the drop, never under it');
        });
        console.log('    follower lag (50 % / 90 % of a 0-20 psi ramp in 1.5 s, tau ' + cfg.boostBar.tauMs + ' ms, step ' + cfg.boostBar.minStepMs + ' ms): ' + report.join('; '));
    }],
];
