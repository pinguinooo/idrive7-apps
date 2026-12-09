'use strict';
// kit car.js demo feed (from upstream 613e839, cauliflowermossgrape/idrive7-apps, MIT): the 20 Hz demo drive runs only
// while the demo is on; with the car's data a 1 s check (unref'd) looks whether the demo is wanted. Live samples are
// emitted as before, and each switch calls every listener's reset once. car.js takes conditionOf from condition.js.
const assert = require('assert');
const path = require('path');
const Car = require(path.join(__dirname, '..', '..', 'kit', 'runtime', 'car'));
const { conditionOf } = require(path.join(__dirname, '..', '..', 'kit', 'runtime', 'condition'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A Car on fake signals; demo: the 'demo' setting ('on' / 'off'), changeable. */
function make(demo) {
    const handlers = {};
    const set = { demo };
    const ctx = {
        log: { info() {}, warn() {}, error() {}, debug() {} }, spec: {},
        settings: { get: (k) => set[k] },
        signals: { watch: (iface, inst, h) => { handlers[iface] = h; return Promise.resolve({ available: true }); } },
    };
    const car = new Car(ctx, ['rpm', 'speed']);
    let samples = 0, steps = 0;
    const want = car._wantDemo.bind(car);
    car._wantDemo = () => { steps++; return want(); };     // once per step of the demo timer
    const orig = car.sim.sample.bind(car.sim);
    car.sim.sample = (t) => { samples++; return orig(t); };
    const got = [];
    let resets = 0;
    car.onSample((d) => got.push(d), () => { resets++; });
    return { car, set, got, handlers, samples: () => samples, steps: () => steps, resets: () => resets };
}

module.exports = [
    ['demo off with live data: no 20 Hz timer, live samples emitted as before', async () => {
        const c = make('off');
        await sleep(150);                                    // the first step (50 ms) ran
        const s0 = c.samples(), k0 = c.steps();
        await sleep(1000);
        assert(c.samples() - s0 <= 2, 'demo samples in 1 s with the demo off: ' + (c.samples() - s0));
        assert(c.steps() - k0 <= 2, 'demo timer steps in 1 s with the demo off: ' + (c.steps() - k0));
        c.handlers['de.bmw.infotainment.vehicle.CDS'].statusEngineSpeed2({ actualValueRPMEngineCrankshaft: 2000 });
        const last = c.got[c.got.length - 1];
        assert(last && last.demo === false && last.rpm > 0, 'the live sample emitted: ' + JSON.stringify(last));
        assert.strictEqual(c.got.filter((d) => d.demo).length, 0, 'no demo sample emitted');
    }],
    ['demo on: about 20 samples a second, emitted', async () => {
        const c = make('on');
        try {
            await sleep(200);
            const n0 = c.got.length;
            await sleep(1000);
            const n = c.got.length - n0;
            assert(n >= 14 && n <= 26, 'demo samples emitted in 1 s: ' + n);
            assert(c.got.slice(n0).every((d) => d.demo === true), 'marked demo');
        } finally { c.set.demo = 'off'; await sleep(120); }  // back to the unref'd 1 s check
    }],
    ['switching demo on and off calls each listener\'s reset once per switch', async () => {
        const c = make('off');
        try {
            await sleep(150);
            assert.strictEqual(c.resets(), 0, 'no switch yet');
            c.set.demo = 'on';
            await sleep(1100);                               // seen at the next 1 s check
            assert.strictEqual(c.resets(), 1, 'one reset at the switch to demo');
            assert(c.car.demoActive, 'demo on');
            c.set.demo = 'off';
            await sleep(150);
            assert.strictEqual(c.resets(), 2, 'one reset at the switch back');
            assert(!c.car.demoActive, 'live again');
        } finally { c.set.demo = 'off'; }
    }],
    ['the demo setting changed (settings.onChange): seen at once, one reset', async () => {
        const c = make('off');
        const fns = [];
        c.car.ctx.settings.onChange = (fn) => fns.push(fn);
        const Car2 = new Car(c.car.ctx, ['rpm']);
        let resets = 0;
        Car2.onSample(() => {}, () => { resets++; });
        try {
            await sleep(150);
            c.set.demo = 'on'; fns.forEach((fn) => fn('demo', 'on'));
            await sleep(60);
            assert(Car2.demoActive, 'demo on within 60 ms of the change');
            assert.strictEqual(resets, 1);
        } finally { c.set.demo = 'off'; fns.forEach((fn) => fn('demo', 'off')); }
        assert(!Car2.demoActive, 'live again at once');
        assert.strictEqual(resets, 2);
    }],
    ['car.js uses condition.js\'s table', () => {
        assert.strictEqual(Car.conditionOf, conditionOf);
        assert.strictEqual(Car.conditionOf('FAHREN'), 10);
        assert.strictEqual(Car.conditionOf(15), undefined);
    }],
];
