'use strict';
/* The kit's sleep guard (kit/runtime/diag.js + condition.js): every check in sleep_guard_checks.js on the real files. */
const path = require('path');
const { run } = require('./sleep_guard_checks');

const KIT = path.join(__dirname, '..', '..', 'kit', 'runtime');

module.exports = [
    ['sleep guard: held 60 s after the car is locked or the head unit is off, resumed on use, never at a start-stop stop',
        () => run(path.join(KIT, 'diag.js'), path.join(KIT, 'condition.js'))],
];
