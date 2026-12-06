'use strict';
/* apps/ridetube_plus/src is a copy of Adam's RideTube fork at the commit apps/ridetube_plus/NOTICE names. Where that
 * fork's repository is on this computer (RIDETUBE_FORK, default ../RideTube-Fork beside this repo's own checkout, the
 * path below), its HEAD must be that commit: a fork that moved on means src/ (or the NOTICE) is behind. Skipped, and
 * said, where the fork is not there. (src/ is not compared file by file: a fix can land here first.) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const FORK = process.env.RIDETUBE_FORK || '/Users/adam/Documents/Projects/RideTube-Fork';

module.exports = [
    ['RideTube Plus: the fork\'s repository (when it is here) is at the commit apps/ridetube_plus/NOTICE names', () => {
        const notice = fs.readFileSync(path.join(__dirname, '..', 'apps', 'ridetube_plus', 'NOTICE'), 'utf8');
        const m = /whole tree at its commit ([0-9a-f]{40})/.exec(notice);
        assert.ok(m, 'NOTICE names the fork\'s commit');
        if (!fs.existsSync(path.join(FORK, '.git'))) { console.log('skipped: no RideTube fork repository at ' + FORK + ' (RIDETUBE_FORK)'); return; }
        const r = spawnSync('git', ['-C', FORK, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
        if (r.error || r.status !== 0) { console.log('skipped: git could not read ' + FORK + ': ' + (r.error || r.stderr)); return; }
        assert.strictEqual(r.stdout.trim(), m[1], FORK + ' is at another commit than NOTICE names: copy the fork to src/ and update NOTICE');
    }],
];
